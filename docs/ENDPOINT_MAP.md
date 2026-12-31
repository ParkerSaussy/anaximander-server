# Anaximander — API Endpoint Map

This map is a companion to [DB_MAP.md](./DB_MAP.md). The implemented routes
below reflect [server/endpoints/](../server/endpoints/); the remaining sections
are a framework for designing and documenting future endpoints, not an API
contract.

## Conventions

- **Current base:** routes use the paths shown below; no versioned API base is
  configured. Future base path: **TBD**.
- **Who:** the current routes are public. Future authentication, roles, and
  permissions are **TBD**; no authentication handlers are implemented.
- **Request → Response:** document request parameters and bodies, response
  shapes, and status codes when decided. `—` means no request body.
- **Notes:** record validation, filtering, pagination, errors, side effects,
  and relevant relationships. Do not treat a placeholder as an implemented route.
- **Identifiers:** the database models use UUIDs; the numeric IDs in seed files
  are reference IDs, not database UUIDs.
- **CORS:** all routes temporarily allow any origin without credentials.
  Browser preflight requests receive allowed methods and requested headers.
- **Offline mode:** if live database startup fails, or `ANAXIMANDER_OFFLINE=1`,
  all data routes read from the bundled snapshot with the same response shapes
  and validation. `/health` and `/api/test` additionally return
  `data_source: "snapshot"` and `snapshot_exported_at`. This choice lasts until
  server restart; `/health` does not continuously probe PostgreSQL.

---

# Theme 1 — Service & Health
Drives: basic service checks and testing a browser request.

| Method | Path | Who | Request → Response | Notes |
|---|---|---|---|---|
| GET | `/` | Public | — → `Anaximander server is running` | Plain-text service message. |
| GET | `/health` | Public | — → `{ "status": "ok" }` | HTTP response only; not a continuous database health check. |
| GET | `/api/test` | Public | — → `{ "status": "ok", "message": "Hello from Anaximander server" }` | Static JSON. |

---

# Theme 2 — Contexts & Views
Drives: selecting a historical context and a view or time frame within it.

Relevant models: `Context`, `ContextType`, `View`, `ViewType`.

| Method | Path | Who | Request → Response | Notes |
|---|---|---|---|---|
| GET | `/api/contexts` | Public | — → `{ "contexts": [context, ...] }` | Each context contains `id`, `name`, `slug`, `time_range`, `description_long`, `detail_url`, `center_lat`, `center_lng`, `zoom`, `createdAt`, `updatedAt`, and `views: [{ "id": "uuid", "name": "...", "index": 1, "timeframe": "...", "description_long": "...", "detail_url": "..." }]`. A view's `index`, `timeframe`, `description_long`, and `detail_url` may be null, as may a context's `detail_url`. Contexts with no views have an empty `views` array. No other association data is returned. Database failures return `500` with `{ "error": "Failed to load contexts" }`. |
| GET | `/api/contexts/:contextId/views/:viewId/instances` | Public | — → `{ "layer_instances": [layerInstance, ...], "node_instances": [nodeInstance, ...], "direct_node_instance_ids": [uuid, ...] }` | Both IDs must be UUIDs. Each layer instance includes its nullable base `layer` and `node_instance_ids`. The direct IDs identify nodes associated with the view independently of any layer. The deduplicated `node_instances` contains the union of layer-linked and direct nodes, each with its nullable base `node` and node type. A view with no layers can still have direct nodes. Invalid UUIDs return `400`; a missing view or one belonging to a different context returns `404`; database failures return `500`. Errors use `{ "error": "..." }`. Older snapshots may omit the direct IDs. |
| TBD | TBD | TBD | TBD | Define remaining context and view discovery, details, and any editing operations. |

---

# Theme 3 — Layers & Layer Instances
Drives: discovering map layers and displaying their view-specific geometry.

Relevant models: `Layer`, `LayerType`, `LayerInstance`. A layer instance can
belong to a layer and a view.

| Method | Path | Who | Request → Response | Notes |
|---|---|---|---|---|
| TBD | TBD | TBD | TBD | Define layer and instance access, geometry representation, and any editing operations. |

---

# Theme 4 — Nodes & Node Instances
Drives: displaying geographic places and their context-specific descriptions.

Relevant models: `Node`, `NodeType`, `NodeInstance`. A node has coordinates
and an optional type; instances can provide names and descriptive overrides.

| Method | Path | Who | Request → Response | Notes |
|---|---|---|---|---|
| GET | `/api/node-types` | Public | — → `{ "node_types": [nodeType, ...] }` | Returns all NodeType attributes: `id`, `slug`, `name`, `description`, `icon_name`, `createdAt`, and `updatedAt`. An empty table returns an empty array. Database failures return `500` with `{ "error": "Failed to load node types" }`. |
| TBD | TBD | TBD | TBD | Define node and instance access, type information, and any editing operations. |

---

# Theme 5 — Layer Instance / Node Instance Associations
Drives: determining which node instances appear in a layer instance.

Relevant model: `LayerInstance_NodeInstance`, the many-to-many join table.
`View_NodeInstance` also connects nodes directly to a view, independently of layers.

| Method | Path | Who | Request → Response | Notes |
|---|---|---|---|---|
| GET | `/api/contexts/:contextId/views/:viewId/instances` | Public | — → layer instances with `node_instance_ids` and deduplicated node instances | Associations are scoped to the requested view; each base node includes its nullable `node_type`, including `icon_name`. |

---

# Theme 6 — Map Data & Reference Types
Drives: loading the data needed by the map and looking up available types.

| Method | Path | Who | Request → Response | Notes |
|---|---|---|---|---|
| TBD | TBD | TBD | TBD | Decide whether map data is assembled by the client or served as a combined response. |
| GET | `/api/node-types` | Public | — → `{ "node_types": [nodeType, ...] }` | Lists all node types and their attributes. |
| TBD | TBD | TBD | TBD | Define access to layer, context, and view types if needed. |

---

# Theme 7 — Import & Export
Drives: any future import or export of historical data or drawn boundaries.
The client currently exports drawn boundaries to files; the server does not
provide an import or export API.

| Method | Path | Who | Request → Response | Notes |
|---|---|---|---|---|
| TBD | TBD | TBD | TBD | Decide supported formats, validation, permissions, and persistence. |

---

# Background Jobs

No background jobs are currently defined. Document any future jobs here,
separately from HTTP endpoints.

# Deferred / Open Decisions

- API base path and versioning.
- Authentication, authorization, and public versus restricted operations.
- Error responses, pagination, filtering, and sorting conventions.
- Read-only versus editing capabilities and import/export scope.
- The current schema does not automatically filter nodes by date.