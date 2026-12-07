# EC2 deployment

The deployment workflow runs on pushes to `main` and can also be started
manually. It uploads the checked-out revision over SSH, installs production
dependencies, starts or restarts the server with PM2, and checks `/health`.

Configure these values in the GitHub **production** environment:

| Kind | Name | Value |
| --- | --- | --- |
| Variable | `EC2_HOST` | EC2 public DNS name or IP address, reachable over SSH from GitHub Actions |
| Variable | `EC2_USER` | SSH user with access to the instance |
| Secret | `EC2_SSH_PRIVATE_KEY` | Private key for that user's authorized SSH key |
| Secret | `EC2_KNOWN_HOSTS` | Verified SSH host-key entry for `EC2_HOST`, in OpenSSH known_hosts format |

Verify the host key through a trusted channel before saving it; do not rely on
an unverified `ssh-keyscan` during deployment. Allow SSH access to the instance
from the runner, using the network restrictions appropriate for your setup.
Configure the instance's security group and any load balancer or reverse proxy
to allow the intended clients to reach the application port.

On the instance, install Node.js 20.19 or newer, npm, PM2, rsync and curl. They
must be on the SSH user's non-interactive `PATH`. Configure PM2's startup
integration for that user (`pm2 startup`, following its instructions), so that
the saved process list starts after a reboot.

Create `~/anaximander-server/.env`, readable only by the deployment user,
before deploying. It must contain `DB_USER`, `DB_KEY` (password), `DB_HOST`,
`DB_PORT` and `DB_NAME`; `PORT` is optional
and defaults to `3000`. Add any other application settings needed by your
environment there. Node loads this file when PM2 starts the server; it is not
uploaded from GitHub. AWS Secrets Manager retrieval is not yet implemented in
the application, so it cannot currently supply the database settings.

Releases are placed under `~/anaximander-server/releases/`, with `current`
pointing to the active release. Old releases are retained and require periodic
cleanup. A failed deployment after switching `current` may require manually
restoring the previous symlink and restarting PM2. The health endpoint checks
that the HTTP server responds, not that the database is reachable.

The deployment script runs `npm run migrate` before activating a new release,
using a symlink to the instance-local environment file. For local development,
run the same command with a root `.env` containing the database settings.
The server now waits for database authentication and
checks that modeled tables and columns exist before listening. Migrations are
transactional and serialized by a PostgreSQL advisory lock. They create missing
tables and add new fields, preserving old fields and existing rows. Renaming a
field adds a new column; it does not copy or remove the old column's values.
Changes to existing column types, defaults or constraints require an explicit
reviewed migration. A new non-null field on populated tables needs a database
default or a separate nullable-add/backfill step; otherwise the migration fails
and rolls back rather than deleting data.

The migration integration test uses a disposable local PostgreSQL database:
set `TEST_DATABASE_URL` to
`postgres://127.0.0.1:<port>/anaximander_migration_test` and run
`node --test test/database.test.js`. Do not point it at an application database;
the test creates and removes its test tables.
