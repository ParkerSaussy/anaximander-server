#!/usr/bin/env bash
set -euo pipefail

# Restrict the release ID before using it as a directory name.
release=${1:?Release ID is required}
case "$release" in
  *[!a-zA-Z0-9-]*|'') echo "Invalid release ID" >&2; exit 1 ;;
esac

base="$HOME/anaximander-server"
release_dir="$base/releases/$release"
env_file="$base/.env"

# Check the instance's configuration and required tools before activating a release.
test -r "$env_file" || { echo "Missing readable $env_file" >&2; exit 1; }
command -v node >/dev/null
command -v npm >/dev/null
command -v pm2 >/dev/null
command -v curl >/dev/null

# Check the database setting without printing its potentially sensitive value.
node --env-file="$env_file" -e 'for (const key of ["DB_USER", "DB_KEY", "DB_HOST", "DB_PORT", "DB_NAME"]) { if (!process.env[key]) { console.error(`${key} is required in the environment file`); process.exit(1); } }'
cd "$release_dir"

# Install the exact production dependencies recorded in the lockfile.
npm ci --omit=dev

# Make instance-local configuration available to the migration's dotenv loader.
ln -s "$env_file" "$release_dir/.env"

# Complete the additive migration before switching the running release.
npm run migrate

# Point PM2 at the new release without overwriting an existing real directory.
if [ -e "$base/current" ] && [ ! -L "$base/current" ]; then
  echo "$base/current must be a symlink, not an existing directory" >&2
  exit 1
fi
ln -sfn "$release_dir" "$base/current"
pm2 startOrRestart "$base/current/ecosystem.config.cjs" --update-env

# Wait for the HTTP server to respond, then persist PM2's process list.
port=$(node --env-file="$env_file" -e 'process.stdout.write(process.env.PORT || "3000")')
for attempt in {1..15}; do
  if curl --fail --silent --show-error --max-time 2 "http://127.0.0.1:$port/health" >/dev/null; then
    pm2 save
    exit 0
  fi
  sleep 2
done
echo "Health check failed on port $port" >&2
exit 1
