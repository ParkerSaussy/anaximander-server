# Anaximander server

This repository is the backend for **Anaximander**, an application for exploring
historical political geography and comparing borders across time. The sister
repository, [anaximander-client](https://github.com/ParkerSaussy/anaximander-client),
contains the React/Vite and MapLibre interface, including historical overlays,
city markers, and boundary drawing.

The backend is in an early stage. It defines a PostgreSQL data model and a
small Express server with read-only context discovery and view instances; it does **not** yet
provide historical-data editing endpoints.
The client loads historical data from view instances and exports drawn
boundaries to files rather than persisting them through this server. S3 and EC2
SDK clients are installed, but are not yet integrated into the app's routes.

## Stack and layout

- Node.js, Express, and the built-in `fetch` API.
- PostgreSQL with Sequelize and `pg`.
- AWS Secrets Manager for EC2 runtime configuration; PM2 for process management.
- GitHub Actions for deployment over SSH to an EC2 checkout.

| Path | Purpose |
| --- | --- |
| [index.js](./index.js) | Loads configuration, checks the database, and starts Express. |
| [app.js](./app.js) | Creates the Express application and registers middleware and endpoints. |
| [server/core/](./server/core/) | Creates endpoint definitions and attaches them to Express. |
| [server/endpoints/](./server/endpoints/) | Defines and collects HTTP endpoints. |
| [server/middlewares/](./server/middlewares/) | Collects global Express middleware. |
| [server/services/](./server/services/) | Shared functionality used by endpoint handlers. |
| [server/db.js](./server/db.js) | Provides access to the initialized database for handlers. |
| [lib/awsInit.js](./lib/awsInit.js) | Loads local environment settings or an AWS secret. |
| [lib/database/DB.js](./lib/database/DB.js) | Registers associations, checks schema readiness, and performs migrations. |
| [lib/database/tables/](./lib/database/tables/) | Sequelize model factories and their index. |
| [lib/database/connectionString.js](./lib/database/connectionString.js) | Builds the PostgreSQL connection URL. |
| [lib/database/seed.js](./lib/database/seed.js) | Imports and verifies seed records and their relationships. |
| [lib/utils.js](./lib/utils.js) | Outbound HTTP request helper. |
| [scripts/migrate.js](./scripts/migrate.js) | Explicit migration entry point. |
| [scripts/seed.js](./scripts/seed.js) | Explicit seed and verification entry point. |
| [scripts/snapshot.js](./scripts/snapshot.js) | Downloads all public database tables and matching API responses for offline use. |
| [offline/database.json](./offline/database.json) | Complete read-only database data snapshot plus API responses. |
| [.github/workflows/deploy.yml](./.github/workflows/deploy.yml) | Current EC2 deployment workflow. |
| [test/](./test/) | Node test runner tests, including an optional PostgreSQL integration test. |

## Getting started

Requirements: Node.js 20.19 or newer and npm. Live data requires an accessible PostgreSQL
database with TLS enabled; offline development can use the included snapshot.
The current Sequelize configuration requests TLS,
forces IPv4, and disables certificate verification; `DB_SSLMODE=disable` alone
should not be assumed to turn off the explicit TLS setting. The default TLS
configuration does **not** verify the server's certificate.

1. Install the dependencies:

   ```sh
   npm ci
   ```

2. Create a `.env` file in the repository root with your own database settings:

   ```dotenv
   DB_HOST=localhost
   DB_PORT=5432
   DB_NAME=anaximander
   DB_USER=your_database_user
   DB_KEY=your_database_password
   PORT=3000
   ```

   Provision the database and user separately, with permissions to connect and
   create or alter the required tables. Do not commit credentials or `.env`.
   In local mode the app loads this file with dotenv; existing environment
   variables take precedence.

3. Apply the schema, then start the server:

   ```sh
   npm run migrate
   npm start
   ```

   Startup authenticates to PostgreSQL and checks for modeled tables and
   columns before opening the HTTP port. Database connections and queries have
   a three-second timeout at runtime. If configuration or database initialization
   fails, startup logs a warning and serves the bundled read-only snapshot instead.
   It does not migrate automatically.

4. Verify the server:

   ```sh
   curl http://localhost:3000/health
   ```

   Use the configured `PORT` if it differs from `3000`.

## Offline development and snapshot refresh

The server can serve every current endpoint without PostgreSQL, AWS credentials,
or internet access:

```sh
ANAXIMANDER_OFFLINE=1 npm start
```

Without that flag, startup tries the live database first and falls back on failure.
The snapshot choice lasts until restart. A database failure after successful startup
still returns an endpoint error; the client independently falls back to its bundled
snapshot on network failures, timeouts, or HTTP 5xx responses.
`/health` and `/api/test` identify server snapshot mode with
`"data_source":"snapshot"` and `"snapshot_exported_at":"..."`. Other response
shapes, UUID validation, context scoping, and missing-view errors are unchanged.
An unreadable or invalid snapshot fails startup rather than serving empty data.

To refresh while connected, with the live database configured in `.env`, run:

```sh
npm run snapshot
# Or, if the client checkout is not the adjacent ../anaximander-client:
npm run snapshot -- /path/to/anaximander-client
```

This performs only reads, in one repeatable-read transaction. It exports every row
and column in every public table (including records not exposed by the API) to
[offline/database.json](./offline/database.json). It also uses the existing service
queries to produce responses for all current routes and every context/view pair.
The matching client snapshot is written to `src/data/offline-snapshot.json` in the
client checkout. Review both snapshots before committing: future tables could contain
data unsuitable for redistribution. No credentials or connection strings are exported.
Refresh and review both repositories together when the API or data changes.
New data endpoints must be added to the exporter and their offline routing tested.

The client needs no running backend for offline API data. These are data snapshots,
not a writable local PostgreSQL instance or a schema backup. Terrain tiles, remote
fonts, and other externally hosted map resources are not cached by this feature.

## Configuration

| Variable | Purpose |
| --- | --- |
| `DB_HOST`, `DB_PORT` | PostgreSQL host and port. |
| `DB_NAME`, `DB_USER`, `DB_KEY` | Database name, username, and password. |
| `DB_SSLMODE` | Optional URL `sslmode`; defaults to `no-verify`. Sequelize also sets explicit TLS options, as noted above. |
| `PORT` | HTTP port; defaults to `3000`. |
| `IS_ENVIRONMENT` | Set to `aws-ec2` to load Secrets Manager instead of `.env`. |
| `SECRETS_REGION` | AWS Secrets Manager region; defaults to `us-west-1`. |
| `ANAXIMANDER_OFFLINE` | Set to `1` to skip live configuration/database initialization and use the read-only snapshot. |

In EC2 mode the app fetches the JSON `SecretString` named
`anaximander-server` and assigns its keys to `process.env`, overwriting
matching existing values. The EC2 identity needs permission to retrieve that
secret and access to Secrets Manager. PM2 sets `IS_ENVIRONMENT=aws-ec2`;
EC2 itself does not automatically set this application-specific variable.
When running a migration manually, set the same mode if it must use the same
secret as the server. Never print the secret or a complete connection URL in
logs or issue reports.

## HTTP interface

| Method | Path | Response |
| --- | --- | --- |
| GET | `/` | `Anaximander server is running` |
| GET | `/health` | `{"status":"ok"}` |
| GET | `/api/test` | `{"status":"ok","message":"Hello from Anaximander server"}` |
| GET | `/api/contexts` | `{"contexts":[...]}`, with each view's ID, name, and index |
| GET | `/api/contexts/:contextId/views/:viewId/instances` | Layer and node instances associated with the view |
| GET | `/api/node-types` | `{"node_types":[...]}`, with all NodeType attributes |

`/health` confirms that the HTTP server responds and identifies snapshot mode
when applicable. It is not a continuous database health check; the database is checked when the app starts. JSON
request parsing is enabled, but there are no authentication handlers yet.
Context discovery includes contexts without views and returns only the ID, name,
and index for each associated view; it does not include other association data.
View instance discovery returns layer instances and their linked node instances,
including their base layers and nodes when present. Nodes without a
layer-instance link are not included.
See the [endpoint map](./docs/ENDPOINT_MAP.md) for the response fields.

### Adding an endpoint

Define endpoints in [server/endpoints/](./server/endpoints/) with
`createEndpoint` from [server/core/](./server/core/), and add them to
[server/endpoints/index.js](./server/endpoints/index.js). The helper accepts
`createEndpoint(method, route, ...middlewares, handler)` or an options object
with `method`, `route`, an array of `middlewares`, and a handler named
`process`. Registration is explicit: the app mounts the exported definitions
after global middleware. Paths are not automatically prefixed, and no
authentication is implied. Shared operations belong
in [server/services/](./server/services/); database-backed handlers can use
`getDatabase()` from [server/db.js](./server/db.js) after startup.

### Test a frontend request

Start the server as described above, then run this in the frontend's browser
console (replace the base URL with your accessible backend URL if needed):

```js
fetch('http://localhost:3000/api/test')
  .then((response) => {
    if (!response.ok) throw new Error(`Request failed: ${response.status}`);
    return response.json();
  })
  .then(console.log)
  .catch(console.error);
```

All routes temporarily permit credential-free cross-origin requests from any
origin, including preflight requests. This does not support cross-origin
cookies or other credentialed requests. Restrict allowed origins when the
frontend and API deployment is finalized. The test route returns static JSON
and does not query the database, although server startup still requires the
database. For a deployed frontend, use an HTTPS backend URL if the frontend
uses HTTPS; browsers block mixed-content HTTP requests.

## Database and migrations

The schema models `Node`, `NodeInstance`, `NodeType`, `Layer`, `LayerInstance`,
`LayerType`, `View`, `ViewType`, `Context`, and `ContextType`. Nodes include
geographic coordinates; layers and layer instances can store GeoJSON data in
JSONB and an optional six-digit hex `color`. Seeded layer instances use their
parent layer's color; the separate GeoJSON feature properties are unchanged.
Layers and layer instances can also provide a `label_icon_url` distinct from
`image_url`; Sengoku seeds use the no-background variants of the clan images.
The North Ise Houses emblem is adapted (traced and resized) from
[Sasa Rindo inverted.svg](https://commons.wikimedia.org/wiki/File:Sasa_Rind%C5%8D_inverted.svg)
by Gameposo, vectorised by Marnanel, licensed
[CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). The South
Hitachi Houses emblem is adapted (traced and resized) from
[Japanese crest mukai Chou.svg](https://commons.wikimedia.org/wiki/File:Japanese_crest_mukai_Chou.svg)
by Mukai, licensed [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/).
These images represent the groups rather than crests shared by every house;
the Minor Daimyō helmet is an original symbol, not a historical family crest.
Views have optional `timeframe`, `convention`, and `index` fields.
The `LayerInstance_NodeInstance` join table connects layer instances and node
instances many-to-many; `View_NodeInstance` connects node instances directly to
views without requiring a layer. Direct nodes remain visible when layers are
hidden. Associations and exact fields are defined in
[DB.js](./lib/database/DB.js) and [tables/](./lib/database/tables/); see the
[database table map](./docs/DB_MAP.md) for field types, constraints, and
relationships.

The JSON files in [seed-data/](./seed-data/) are not imported automatically.
After migrating, import them into the database specified **in `.env`** with
`npm run seed`; use `npm run seed -- --verify` to check the stored records
without inserting anything. The importer maps numeric seed references to
database UUIDs, validates relationships, and runs in one transaction. Repeating
it reuses matching records; duplicate slugs or conflicting existing seed fields
cause an error and rollback rather than overwriting data. Records not mentioned
in the seeds are left untouched. The seed command reads `.env` directly, not
AWS Secrets Manager or conflicting process environment values.

The layer-instance seeds cover the 1467, 1477, 1487, 1493, 1543, 1560, 1575,
1600, and 1614–1615 views. Their
boundaries are approximate reconstructions; the 1467 and 1477 sets differ from
the client repository's earlier clan maps. The source and license of the
underlying base map are unidentified; review rights before redistribution.
Coastlines were realigned to Natural Earth 10m (public domain); inland borders
follow the source tracing and remain approximate.
A seed may name its parent with `parent_layer_instance_id`, using the parent's
numeric seed ID. Branches are grouped under a family anchor in the same view;
this grouping does not imply political subordination. Existing seeded records
with different parent links must be reconciled before the importer can verify
or reuse them. Clans without uploaded artwork have null image fields.

Node coordinates marked approximate identify an area rather than a surveyed
site. Some nodes are later than 1467 or have uncertain dates; descriptions
flag these cases, but the schema does not automatically filter nodes by date.
Node descriptions provide general site history; node-instance descriptions add
view or layer context without repeating it. An instance description can be null
when no distinct contextual detail is available.
The Sengoku context uses 1467–1615 as its scope, though historians use
different endpoints. Its overview draws on
[Britannica's Sengoku history](https://www.britannica.com/place/Japan/The-Onin-War-1467-77)
and the [National Park Service's overview](https://www.nps.gov/gett/learn/historyculture/sengoku-jidai.htm).
The Kaga Rebellion view covers the uprising beginning in 1487 and Masachika's
defeat in 1488; its background and aftermath draw on the
[Kaga Rebellion](https://en.wikipedia.org/wiki/Kaga_Rebellion) and
[Togashi Masachika](https://en.wikipedia.org/wiki/Togashi_Masachika) histories.
The Meiō Incident view draws on the [Meiō incident](https://en.wikipedia.org/wiki/Mei%C5%8D_coup)
and [Ashikaga Yoshitane](https://en.wikipedia.org/wiki/Ashikaga_Yoshitane) histories.
The Arrival of Firearms view draws on the [Tanegashima matchlock](https://en.wikipedia.org/wiki/Tanegashima_(gun))
and [Tanegashima Tokitaka](https://en.wikipedia.org/wiki/Tanegashima_Tokitaka) histories;
1543 marks the conventional arrival of European-style matchlocks, not the
first knowledge of gunpowder in Japan.
These three views include historical clan layers and dated site instances.
Palace residences are classified separately from settlements and fortifications.
Node types can specify an `icon_name` from the installed
[Lucide](https://lucide.dev/icons/) icon set or an absolute HTTP(S) image URL.
The field is nullable for existing records, and migration does not backfill it.
The view-instances endpoint includes the node type and icon name for rendering.
Japanese Castle (`japanese-castle`) is a child of Fortification and uses the
S3 `icons/japanese-castle.svg` image. All previously assigned fortification
nodes use this subtype; Fortification remains available as its parent.
Tōjō, Orizu, Tateishi, and Taiheiji castles, Uchida in Sanuki, and the unnamed
Hosokawa and Isshiki residences in Kyōto are omitted pending reliable site
identification. Ayabe's identification is uncertain and noted in its record.
The [layer–node join seeds](./seed-data/layer-instance-node-instance.json)
associate node instances with clan layer instances for the 1467 view. They
include some nominal provincial or deputy relationships, not just direct
control; the Ashikaga links include rival Koga and Horikoshi branches. The
data2 sites with later or uncertain 1467 associations are generally left
unlinked; the battles and data3/data4 sites described below use different
grouping criteria. These numeric references also require UUID mapping on import.
The [view–node join seeds](./seed-data/view-node-instance.json) use entries such
as `{ "view_id": 1, "node_instance_id": 116 }` with numeric seed IDs. Battle
nodes are currently linked this way, not through clan layers.

The first phased import from `sengoku_castles` adds ten Kantō castle records:
Hachiōji, Oshi, Hachigata, Iwatsuki, Musashi-Matsuyama, Minowa, Numata,
Nagurumi, Umayabashi (Maebashi), and Kanayama in Kōzuke. Source point
coordinates and English detail links are retained; event-year bounds are not
treated as founding dates. Kanayama in Kōzuke remains separate from the existing
Aki castle of the same name.

Eight of these castles have distinct, past-tense histories for the 1575 view.
Five are associated with the Hōjō and Minowa with the Takeda; descriptions
identify local Narita, Ōta and Yura connections where appropriate. Numata and
Umayabashi use direct view associations because precise allegiance in 1575
remains uncertain. Hachiōji and Nagurumi have base histories only, pending
suitable view-specific evidence. A node need not have an instance until a
supported view association is available. These records are included in the
completed live import described below.

Two subsequent batches add nineteen sites: fourteen in Kantō, Shinano and Kai,
and five in Echigo, Etchū and Kaga. These include Kōnodai, Kururi, Tateyama in
Awa, Karasawayama, Oda in Hitachi, Ueda, Kaizu, Katsurao, Toishi, Fukashi,
Takatō, Uehara, Shinpu, Iwadono, Samegao, Uozu, Toyama, Matsukura in Etchū,
and Kanazawa. All use the Japanese Castle subtype. Source points retain their
original precision, including approximate coordinates; English detail links
are preferred, with Japanese castle articles used where no English one exists.

The batches add thirty-two distinct instances across 1543, 1560, 1575 and
1600, preserving ownership changes instead of reusing one description in every
view. Fukashi changes from Ogasawara to Takeda, while Matsukura and Uozu change
from Shiina to Uesugi. Tateyama in Awa and Ueda appear only in 1600; Shinpu has
a base history but no contemporary instance in the available views. Katsurao
and Uehara appear in 1543, not as unchanged seats in later views. Karasawayama's
Sano house and the local Oda of Hitachi are identified in prose; direct view
links avoid inventing a Sano layer or confusing the Hitachi family with
Nobunaga's Oda. The 1560 and 1575 Kanazawa instances describe Oyama Gobō, the
fortified Hongan-ji center, rather than the later Maeda castle.

The next central-Japan phase adds twelve castles: Kanegasaki, Kitanoshō,
Matsukura in Hida, Odani, Azuchi, Sakamoto, Nagahama, Sawayama, Ōtsu, Ōgaki,
Iwamura, and Iwakura. Existing Kannonji and Inabayama/Gifu records are reused
rather than duplicated. The new records retain the supplied point coordinates,
including the approximate Kitanoshō location, and use the Japanese Castle type.
Kitanoshō's history distinguishes Shibata's stronghold from the later Yūki/Fukui
complex. The [Japanese Matsukura article](https://ja.wikipedia.org/wiki/%E6%9D%BE%E5%80%89%E5%9F%8E_%28%E9%A3%9B%E9%A8%A8%E5%9B%BD%29)
is used because the English Hida stub confuses its builder with the Shiina.
The [Japanese Nagahama history](https://ja.wikipedia.org/wiki/%E9%95%B7%E6%B5%9C%E5%9F%8E_%28%E8%BF%91%E6%B1%9F%E5%9B%BD%29)
supports construction after the grant of 1573 and completion in the mid-1570s.

Sixteen instances cover 1543, 1560, 1575 and 1600, with fourteen clan links
and two direct view links for the Aoki holding at Kitanoshō and Itō Morimasa's
Ōgaki. Iwamura remains Takeda-held in early summer 1575; its Oda recapture
later that year is not projected backward. Sawayama changes from Oda service
under Niwa Nagahide in 1575 to the Ishida base in 1600. Azuchi and Matsukura
in Hida have base histories only, and Kitanoshō has no early-summer 1575
instance. Nagahama describes a developing Hashiba base rather than asserting
all later features were already complete.

The completion batch adds eighty more sites across Tōkai, Ise and Iga, the
Kinai, western Honshū, Shikoku, Kyūshū and northern Japan. Across all batches,
121 new site records account for the source inventory's missing entries.
The [castle coverage manifest](./seed-data/sengoku-castle-coverage.json)
resolves all 162 supplied sites to a seed node, including reused aliases:
Satō-Kanayama uses the existing Aki Kanayama record, Kikuchi uses Waifu, and
Kiriyama uses the existing castle above Tage Gosho. Existing records are
preserved rather than replaced with another spelling or approximate point.

Sunpu Castle is separate from the earlier Sunpu settlement and Imagawa
residence. The Nakamura seat in Tosa uses Palace, while castles and fortified
religious compounds use Japanese Castle. Histories distinguish earlier
residences and defenses from later reconstructions; an event-year bound is
not treated as a founding date. New points retain the supplied coordinates.

The completion adds 103 instances across 1487–1488, 1493, 1543, 1560, 1575,
1600 and 1614–1615. The phased import therefore adds 159 instances in total.
Komakiyama, Yamanaka, Miyao and Nagoya in Hizen have base histories only:
their active periods fell between available settings, or their foundation
could not be established before the relevant view. Sunpu Castle appears only
in 1600 and 1614, not as another copy of the earlier town or residence.

Instances describe supported Japan-wide historical snapshots, not only the
year of each castle's best-known siege. Their clan links reflect contemporary
control; unmodeled houses are named in prose and use direct view placement.
Later transfers are not projected backward into the early-summer 1575 setting
or the Sekigahara crisis. Short-lived sites without a defensible contemporary
association retain base histories only.

The completed castle import was published non-destructively on 2026-12-31:
121 new sites, 159 instances, 132 clan links and 27 direct view links. This
brought the live totals to 345 nodes and 383 node instances. All pre-existing
rows, IDs, timestamps and relationships were preserved. Seed verification
passed, and both offline snapshots were refreshed from one consistent live
export covering all 12 public tables and 14 route responses. The server and
client snapshots agree, and all 11 live data endpoints match the exported
responses. Refresh both snapshots after subsequent seed imports.

For the Hosokawa and Ōuchi sites in `data5.txt`, existing sites are reused and
modern town-center coordinates are approximate. Later or insufficiently
verified 1467 associations are left unassigned; in particular, Sanuki's
Takamatsu Castle dates from 1588. The proposed Hosokawa residence, Koshiyama
Castle, and Utazu Castle remain unidentified rather than receiving invented
coordinates. Historical references include [Yagi Castle](https://ja.wikipedia.org/wiki/%E5%85%AB%E6%9C%A8%E5%9F%8E_(%E4%B8%B9%E6%B3%A2%E5%9B%BD)),
[Shōzui Castle](https://en.wikipedia.org/wiki/Sh%C5%8Dzui_Castle),
[Itami Castle](https://en.wikipedia.org/wiki/Itami_Castle),
[Takamatsu Castle](https://en.wikipedia.org/wiki/Takamatsu_Castle_(Sanuki)),
[Tachibanayama Castle](https://en.wikipedia.org/wiki/Tachibana_Castle), and
[Yoshida-Kōriyama Castle](https://en.wikipedia.org/wiki/Yoshida-K%C5%8Driyama_Castle).

The Ōnin War battle seeds cover engagements from 1467 through 1477. They are
hidden.

Battle `startDate`/`endDate` values use the Julian calendar, as historians cite
pre-1582 dates, converted from Japanese lunisolar dates with
[HuTime](https://www.hutime.jp/basicdata/calendar/form.html) and stored at 12:00
UTC. `endDate` is empty when sources give one date.

`startDatePrecision` and `endDatePrecision` (`year`, `month` or `day`) say how
much of each date is known; a date and its precision are set together. Unknown
parts are stored as `01` and must not be displayed. Funaokayama, Hōrin-ji
(September 1468), Shiba Yakushidō (April 1469) and the Kizu fighting (August
1470) are known to the month, and the first Dakeyama capture only to the year
(1471). A lunar month spans two Julian months, so these use the month containing
the cited part of it, or most of it; Hōrin-ji's lunar month is split almost
evenly and uses the month in which it began. The first Kannonji siege date is
the surrender.
Several locations use a temple, castle, or wider district as an approximation;
separate events at the same castle share coordinates and may overlap on a map.
The 1467 view is not date-filtered, so it also returns these later battles.
Marker sizes reflect relative historical significance rather than known troop
counts. Event years, locations, and participants can be checked against
[Kyōto City's overview](https://www2.city.kyoto.lg.jp/somu/rekishi/fm/nenpyou/htmlsheet/toshi14.html),
[Goryō](https://ja.wikipedia.org/wiki/御霊合戦),
[Kamigyō](https://ja.wikipedia.org/wiki/上京の戦い),
[Higashi-Iwakura](https://ja.wikipedia.org/wiki/東岩倉の戦い),
[Shōkoku-ji](https://ja.wikipedia.org/wiki/相国寺の戦い),
[Kannonji Castle](https://ja.wikipedia.org/wiki/観音寺城),
[Nishioka](https://ja.wikipedia.org/wiki/西岡の戦い),
[Wakae Castle](https://ja.wikipedia.org/wiki/若江城の戦い_%28室町時代%29),
[Kizu Castle](https://ja.wikipedia.org/wiki/木津城_%28山城国%29), and
[Dakeyama Castle](https://ja.wikipedia.org/wiki/嶽山城).

For [data2.txt](./data2.txt), Takebeyama, Yata, and Hatta are treated as names
for one castle; Isawa Yakata and Kawada Yakata likewise identify one
residence. Kumanoshō Castle and the Kumamoto settlement are distinct. Some
markers use a shared regional coordinate where individual sites are not
verified; their descriptions say so. The site identifications and chronology
can be checked against the [Hiyama historic-site listing](https://kunishitei.bunka.go.jp/heritage/detail/401/273),
[Takebeyama Castle](https://ja.wikipedia.org/wiki/建部山城),
[Kumanoshō Castle](https://ja.wikipedia.org/wiki/隈庄城),
[Kyōgoku clan sites](https://en.wikipedia.org/wiki/Ky%C5%8Dgoku_clan_ruins),
and [Isawa Yakata](https://ja.wikipedia.org/wiki/石和館).

New sites from that list without a 1467 link are Minato, Ōdate and Chausudate
(Hiyama), Tosaminato, Kaminoyama, Noheji, Takatori, Shirahama,
Inamura, Okamoto, Mukaihaguroyama, Mochibune, Isshiki (Mikawa), Kumanoshō,
Kumamoto, Kazahaya, Kashiwabara, Jōheiji, Mito, Dazaifu, Tateyama (Yonezawa),
Izumi, Isawa Yakata, and Ōkuwa. Existing Sannohe, Nochiseyama, Uchi,
Katsuyama (Nagato), Ayabe (Hizen), and Inabayama also remain unlinked. Some are
known to be later; the others lack a sufficiently certain 1467 association.

For [data3.txt](./data3.txt), newly added settlements are linked to the clan
groups supplied in that list. These links indicate regional associations, not
verified direct control in 1467. Coordinates generally use modern city centers,
stations, temples, or other landmarks as proxies, not surveyed medieval town
centers; descriptions identify the reference point. The linked source pages
identify those geographic references and do not necessarily establish medieval
control or settlement dates. Where a marker falls outside its linked clan's
approximate boundary, its description notes the discrepancy; the map does not
by itself establish who ruled a settlement. Historical associations and
chronology can also be checked against [Tōno](https://en.wikipedia.org/wiki/T%C5%8Dno),
[Mito Castle](https://en.wikipedia.org/wiki/Mito_Castle),
[Namioka Castle](https://en.wikipedia.org/wiki/Namioka_Castle), and
[Yonezawa Castle](https://en.wikipedia.org/wiki/Yonezawa_Castle).
Some settlements or later urban forms have
uncertain dates, and the 1467 view does not filter them out. In particular,
Kōfu's development as a Takeda seat followed the 1519 move, and Imai's
fortified temple-town development was later. The list's identification of
Yōkaichiba with Yoshida has not been verified; the Yoshida marker uses modern
Fujiyoshida and does not treat Yōkaichiba as an alias. Existing settlements
from the list and their prior associations remain unchanged.

For [data4.txt](./data4.txt), Namioka Castle and settlement and Aburakawa
reuse existing records; Ōhama is the historic port area of Aburakawa, not a
separate node. The Namioka Castle link and new Ushirogata, Kichinai, and
Kawahara Gosho links indicate historical or possible regional associations,
not established control or occupation in 1467. Kawahara Gosho represents a
presumed aristocratic residence, not a separately verified imperial palace.
Kichinai uses a modern district coordinate and Kawahara an estimated site
coordinate; both site identifications are uncertain. The Namioka boundary
does not contain these markers, and the 1467 view is not date-filtered.
Sources include [Aomori City's castle overview](https://www.city.aomori.aomori.jp/bunka_sports_kankou/bunka_geijutsu/1005024/1005084/1005085/1005098/1005099.html),
the city's descriptions of [Kichinai-date](https://www.library.city.aomori.aomori.jp/aomoricity_history/joukanmap/j31.html)
and [Kawahara-date](https://www.library.city.aomori.aomori.jp/aomoricity_history/joukanmap/j29.html),
an [estimated Kawahara coordinate](https://japancastlemap.com/castle/331249/),
and [Hirosaki's history of northern trade](https://adeac.jp/hirosaki-lib/texthtml/d100010/mp000020-100010/ht030520).

The seven Uesugi towns in [data5.txt](./data5.txt) are grouped under that clan for the
1467 view. Those associations include regional and political context, not
necessarily direct control. Fuchū in Echigo and Musashi are separate places;
Echigo's Fuchū is also distinct from the Naoetsu port. Markers use modern
city-center or later landmark coordinates as approximations, not verified
medieval settlement boundaries. Kawagoe and Odawara towns are separate from
their castle nodes. Sources include the [Kyōtoku conflict](https://en.wikipedia.org/wiki/Ky%C5%8Dtoku_incident),
[Kawagoe Castle](https://en.wikipedia.org/wiki/Kawagoe_Castle), and
[Shinagawa's later post station](https://ja.wikipedia.org/wiki/%E5%93%81%E5%B7%9D%E5%AE%BF).

The Date section of that list reuses the existing Yanagawa, Fukushima, and
Yonezawa towns and adds Kōri separately from Kōri-Nishiyama Castle. Their
regional associations do not establish direct control at every site in 1467.
Yonezawa is distinct from the modern city of Nagai; its marker falls outside
the approximate Date boundary. Kōri's marker uses the modern town center, and
the nearby castle's prominence as a Date center belongs to the 16th century.
The timing of local silver mining and the detailed extent of 1467 trade or
authority require further research. See [Kōri](https://en.wikipedia.org/wiki/Koori,_Fukushima),
[Kōri-Nishiyama Castle](https://en.wikipedia.org/wiki/K%C5%8Dri-Nishiyama_Castle),
and [Yonezawa Castle](https://en.wikipedia.org/wiki/Yonezawa_Castle).

Run `npm run migrate` explicitly before starting a release that needs schema
changes. Migration uses a PostgreSQL transaction and advisory lock, creating
missing tables and adding missing columns with Sequelize
`alter: { drop: false }`. It does not remove existing columns or automatically
change existing types, constraints, or defaults. Renames create a new field
without copying the old value. New non-null columns on populated tables need a
compatible default or a separate nullable-add and backfill migration; failures
roll back. Take and verify backups before schema changes, and review database
permissions and generated changes.

## Deployment and operations

The [GitHub Actions workflow](./.github/workflows/deploy.yml) runs on pushes to
`main` or manual dispatch. It connects over SSH to EC2, changes to
`~/anaximander-server`, runs `git pull --ff-only origin main`,
`npm ci --omit=dev`, and `pm2 reload ecosystem.config.cjs --update-env`.
The instance therefore needs an existing checkout, access to the Git remote,
Node/npm, PM2, and an already configured PM2 application.

The workflow expects GitHub Actions **secrets** `EC2_HOST`, `EC2_USERNAME`,
and `EC2_SSH_KEY`. It does not invoke the separate
[deploy.sh](./.github/scripts/deploy.sh), run migrations, check `/health`,
or verify a checked-out revision other than the latest `origin/main`.
Run required migrations separately using the correct production configuration
before reloading a release. See [deployment and maintenance](./docs/DEPLOYMENT.md)
for setup, startup, troubleshooting, and the distinction between the two
deployment paths.

## Tests

The `npm test` script is currently a placeholder that exits with an error.
Run individual tests with Node's test runner, for example:

```sh
node --test test/awsInit.test.js test/connectionString.test.js
```

Other tests are in [test/](./test/); some expectations may need updating as
models and deployment change. The optional `test/database.test.js` runs only
when `TEST_DATABASE_URL` is set and creates and drops tables. Use only a
disposable TLS-enabled local PostgreSQL database named
`anaximander_migration_test`; never point it at development or production data.
See [deployment and maintenance](./docs/DEPLOYMENT.md) for its invocation and
known limitations.

## Maintaining the project

- Register new model factories in [tables/index.js](./lib/database/tables/index.js)
  and define their associations in [DB.js](./lib/database/DB.js). Review schema
  compatibility and run migrations before deploying code that needs new fields.
- Add and test routes deliberately; the bundled client does not yet consume
  these models. Coordinate response formats and integration with the client.
- Keep credentials in the appropriate local or AWS secret store, review
  dependency updates and `npm audit`, and never commit `.env` or private keys.
- Record provenance, licensing, and attribution for historical data before
  adding or redistributing it. The client repository documents its current
  sources and the GPLv3 licensing of its historical boundary dataset.
