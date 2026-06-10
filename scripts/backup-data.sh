#!/usr/bin/env bash
set -euo pipefail

DATA_FILE="${DELTA_DATA_FILE:-/opt/delta-service-miniapp/shared/data/db.json}"
BACKUP_DIR="${DELTA_BACKUP_DIR:-/opt/delta-service-miniapp/backups}"
KEEP_DAYS="${DELTA_BACKUP_KEEP_DAYS:-14}"
ENV_FILE="${DELTA_BACKUP_ENV_FILE:-/opt/delta-service-miniapp/current/.env.backup}"

if [[ -f "${ENV_FILE}" ]]; then
  # shellcheck disable=SC1090
  source "${ENV_FILE}"
fi

notify_failure() {
  local message="$1"
  if [[ -n "${ALERT_WEBHOOK_URL:-}" ]] && command -v curl >/dev/null 2>&1; then
    curl -fsS -m 5 \
      -H 'content-type: application/json' \
      -d "{\"title\":\"Delta 备份失败\",\"detail\":\"${message//\"/\\\"}\",\"service\":\"delta-service-miniapp\",\"time\":\"$(date '+%Y-%m-%d %H:%M:%S')\"}" \
      "${ALERT_WEBHOOK_URL}" >/dev/null || true
  fi
}

trap 'notify_failure "backup command failed at line ${LINENO}"' ERR

mkdir -p "${BACKUP_DIR}"
STAMP="$(date +%Y%m%d-%H%M%S)"

if [[ -n "${DATABASE_URL:-}" ]]; then
  if ! command -v pg_dump >/dev/null 2>&1; then
    echo "pg_dump is required for PostgreSQL backups" >&2
    exit 1
  fi
  BACKUP_FILE="${BACKUP_DIR}/postgres-${STAMP}.dump"
  pg_dump "${DATABASE_URL}" --format=custom --file="${BACKUP_FILE}"
  find "${BACKUP_DIR}" -name 'postgres-*.dump' -type f -mtime +"${KEEP_DAYS}" -delete
else
  if [[ ! -f "${DATA_FILE}" ]]; then
    echo "data file not found: ${DATA_FILE}" >&2
    exit 1
  fi
  BACKUP_FILE="${BACKUP_DIR}/db-${STAMP}.json.gz"
  gzip -c "${DATA_FILE}" > "${BACKUP_FILE}"
  find "${BACKUP_DIR}" -name 'db-*.json.gz' -type f -mtime +"${KEEP_DAYS}" -delete
fi

SIZE="$(wc -c < "${BACKUP_FILE}" | tr -d ' ')"
if command -v sha256sum >/dev/null 2>&1; then
  SHA256="$(sha256sum "${BACKUP_FILE}" | awk '{print $1}')"
else
  SHA256="$(shasum -a 256 "${BACKUP_FILE}" | awk '{print $1}')"
fi
LATEST_FILE="${BACKUP_DIR}/latest.json"
cat > "${LATEST_FILE}" <<JSON
{
  "ok": true,
  "file": "$(basename "${BACKUP_FILE}")",
  "path": "${BACKUP_FILE}",
  "backupDir": "${BACKUP_DIR}",
  "size": ${SIZE},
  "sha256": "${SHA256}",
  "createdAt": "$(date -Iseconds)",
  "keepDays": ${KEEP_DAYS}
}
JSON

echo "${BACKUP_FILE}"
