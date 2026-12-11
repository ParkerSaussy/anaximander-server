# EC2 deployment and maintenance

## Current GitHub Actions deployment

[deploy.yml](../.github/workflows/deploy.yml) runs on pushes to `main` and
through manual dispatch. It uses SSH to run these commands on the instance:

```sh
cd ~/anaximander-server
git pull --ff-only origin main
npm ci --omit=dev
pm2 reload ecosystem.config.cjs --update-env
```

The workflow always pulls the latest `origin/main`, including for manual
dispatch. It requires an existing clean checkout with access to that remote,
and does not itself run migrations, start a missing PM2 process, perform a
health check, or implement an automated rollback. Configure these GitHub
Actions secrets for the repository or the deployment's applicable scope:

| Secret | Purpose |
| --- | --- |
| `EC2_HOST` | SSH-reachable instance hostname or IP. |
| `EC2_USERNAME` | SSH user with access to the checkout and PM2 process. |
| `EC2_SSH_KEY` | That user's private SSH key. |

The workflow does not configure SSH host fingerprint verification explicitly;
review the action's host verification options before relying on this path.
Restrict instance access and network exposure appropriately.

## Instance setup and configuration

Install Node.js 20.19 or newer, npm, Git, and PM2. The SSH user's
non-interactive shell must be able to find them and authenticate to the Git
remote. Clone this repository to `~/anaximander-server`, install dependencies,
and start the PM2 app from that directory:

```sh
cd ~/anaximander-server
npm ci --omit=dev
pm2 start ecosystem.config.cjs
pm2 save
```

Configure `pm2 startup` for that user and follow its printed instructions if
the process should restart after a reboot. The PM2 configuration sets
`IS_ENVIRONMENT=aws-ec2`, causing the application to fetch the JSON
`SecretString` named `anaximander-server` from Secrets Manager. Provide
`DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER`, and `DB_KEY` in that secret;
`PORT` and `DB_SSLMODE` are optional. `SECRETS_REGION` defaults to
`us-west-1` and can be set in the process environment. The instance needs AWS
credentials/instance-role permissions and network access to Secrets Manager
and PostgreSQL. Secret keys overwrite matching process environment values.

Run required migrations **before** reloading the application; the current
workflow does not do this. From the checkout, to use the same Secrets Manager
path as PM2:

```sh
IS_ENVIRONMENT=aws-ec2 npm run migrate
```

For a first deployment, migrate before starting PM2. The app will not listen
until database authentication and its schema check succeed. The local `.env`
file is used only when `IS_ENVIRONMENT` is not `aws-ec2`; an EC2 shell running
the migration without that flag can therefore target a different database
than PM2. See the [README](../README.md#configuration) for configuration and
TLS details.

## Verify and troubleshoot

Check `pm2 status`, `pm2 logs anaximander-server`, and
`curl http://127.0.0.1:3000/health` (replace `3000` with `PORT`). The health
route checks HTTP responsiveness, not ongoing database health. A failure before
the server listens can appear as an HTTP timeout.

If database connection times out, check the effective database host and port
from the secret, DNS resolution and TCP connectivity from the instance, and
the database listener and network path. If TCP succeeds, investigate TLS and
authentication. Never log the full connection string or secret. If startup
reports missing schema, run the migration with the intended configuration.

Migrations use a transaction and advisory lock to add tables and columns
without dropping existing ones. They do not automatically modify existing
column types or backfill renamed fields. A new required column on a populated
table needs a suitable default or a separately planned backfill. Back up the
database and review changes before migrating.

## Separate release-directory script

[deploy.sh](../.github/scripts/deploy.sh) is a separate, currently **unused by
the workflow**, deployment path. It expects a release already uploaded under
`~/anaximander-server/releases/<release-id>` and a readable
`~/anaximander-server/.env`; it runs `npm ci`, links that file, migrates, switches
`current`, reloads PM2, checks `/health`, and saves PM2's process list.
Its `.env` validation and release-directory assumptions differ from the
current workflow and PM2 Secrets Manager configuration. Do not assume it is
interchangeable with the current workflow without reconciling and testing
those settings.

## Database integration test

`test/database.test.js` is gated by `TEST_DATABASE_URL` and creates and removes
tables. Only use a disposable, TLS-enabled PostgreSQL database named
`anaximander_migration_test` on `127.0.0.1`, never an application database:

```sh
TEST_DATABASE_URL='postgres://USER:PASSWORD@127.0.0.1:5432/anaximander_migration_test' \
  node --test test/database.test.js
```

Replace the example credentials and port with disposable test values. Avoid
placing real passwords in shell history. The integration test and registry
expectations currently reference older model fields and may need updating for
the current schema.
