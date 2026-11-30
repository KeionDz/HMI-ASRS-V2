#!/bin/sh
# Start of the HMI backend container: bring the database schema up to date,
# then start the API. A failed migration stops the container (and the
# launcher reports it) instead of running the API on an old schema.
set -e
echo "[HMI backend] Applying database migrations..."
node node_modules/node-pg-migrate/bin/node-pg-migrate.js up \
  --migrations-dir dist/db/migrations \
  --migration-file-language js
echo "[HMI backend] Starting the API on port ${PORT:-3000} (release ${HMI_VERSION:-dev})"
exec node dist/server.js
