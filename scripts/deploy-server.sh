#!/usr/bin/env bash
set -euo pipefail

HOST="${DELTA_DEPLOY_HOST:-8.149.140.26}"
USER="${DELTA_DEPLOY_USER:-root}"
APP_DIR="${DELTA_APP_DIR:-/opt/delta-service-miniapp/current}"
SHARED_DATA_DIR="${DELTA_SHARED_DATA_DIR:-/opt/delta-service-miniapp/shared/data}"
SERVICE="${DELTA_SERVICE:-delta-service-miniapp}"

if ! command -v rsync >/dev/null 2>&1; then
  echo "rsync is required" >&2
  exit 1
fi

rsync -az --delete \
  --exclude 'data' \
  server/ "${USER}@${HOST}:${APP_DIR}/server/"

rsync -az package.json package-lock.json "${USER}@${HOST}:${APP_DIR}/"
ssh "${USER}@${HOST}" "mkdir -p '${APP_DIR}/scripts'"
rsync -az scripts/ "${USER}@${HOST}:${APP_DIR}/scripts/"

ssh "${USER}@${HOST}" "
  set -e
  mkdir -p '${SHARED_DATA_DIR}'
  rm -rf '${APP_DIR}/server/data'
  ln -s '${SHARED_DATA_DIR}' '${APP_DIR}/server/data'
  cd '${APP_DIR}'
  npm ci --omit=dev
  node --check '${APP_DIR}/server/src/server.js'
  node --check '${APP_DIR}/server/src/seed.js'
  node --check '${APP_DIR}/server/src/store.js'
  node --check '${APP_DIR}/server/admin/app.js'
  node --check '${APP_DIR}/scripts/apply-migrations.js'
  if systemctl show '${SERVICE}' -p Environment --no-pager | grep -q 'DATABASE_URL='; then
    export \$(systemctl show '${SERVICE}' -p Environment --no-pager | sed 's/^Environment=//')
    node '${APP_DIR}/scripts/apply-migrations.js'
  fi
  systemctl restart '${SERVICE}'
  systemctl is-active '${SERVICE}'
"
