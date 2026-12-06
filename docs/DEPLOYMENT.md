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
before deploying. At minimum it must contain `DATABASE_URL`; `PORT` is optional
and defaults to `3000`. Add any other application settings needed by your
environment there. Node loads this file when PM2 starts the server; it is not
uploaded from GitHub. AWS Secrets Manager retrieval is not yet implemented in
the application, so it cannot currently supply `DATABASE_URL`.

Releases are placed under `~/anaximander-server/releases/`, with `current`
pointing to the active release. Old releases are retained and require periodic
cleanup. A failed deployment after switching `current` may require manually
restoring the previous symlink and restarting PM2. The health endpoint checks
that the HTTP server responds, not that the database is reachable.
