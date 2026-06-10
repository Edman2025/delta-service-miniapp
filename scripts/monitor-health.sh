#!/usr/bin/env bash
set -euo pipefail

HEALTH_URL="${DELTA_HEALTH_URL:-https://api-hepai.xunlian.co/delta-api/api/health}"
LOG_DIR="${DELTA_MONITOR_LOG_DIR:-/opt/delta-service-miniapp/monitoring}"
ENV_FILE="${DELTA_MONITOR_ENV_FILE:-/opt/delta-service-miniapp/current/.env.backup}"

if [[ -f "${ENV_FILE}" ]]; then
  # shellcheck disable=SC1090
  source "${ENV_FILE}"
fi

mkdir -p "${LOG_DIR}"
STAMP="$(date '+%Y-%m-%d %H:%M:%S')"
RESULT_FILE="${LOG_DIR}/latest-health.json"

json_string_file() {
  node -e "const fs=require('fs'); process.stdout.write(JSON.stringify(fs.readFileSync(process.argv[1], 'utf8')))" "$1"
}

notify_failure() {
  local message="$1"
  if [[ -n "${ALERT_WEBHOOK_URL:-}" ]] && command -v curl >/dev/null 2>&1; then
    curl -fsS -m 5 \
      -H 'content-type: application/json' \
      -d "{\"title\":\"Delta 健康检查失败\",\"detail\":\"${message//\"/\\\"}\",\"service\":\"delta-service-miniapp\",\"time\":\"${STAMP}\"}" \
      "${ALERT_WEBHOOK_URL}" >/dev/null || true
  fi
}

BODY="$(mktemp)"
HTTP_CODE="$(curl -k -sS -m 10 -o "${BODY}" -w '%{http_code}' "${HEALTH_URL}" || true)"
if [[ "${HTTP_CODE}" != "200" ]]; then
  MESSAGE="health check failed: ${HTTP_CODE} ${HEALTH_URL}"
  echo "{\"ok\":false,\"time\":\"${STAMP}\",\"url\":\"${HEALTH_URL}\",\"httpCode\":\"${HTTP_CODE}\",\"body\":$(json_string_file "${BODY}")}" > "${RESULT_FILE}"
  notify_failure "${MESSAGE}"
  rm -f "${BODY}"
  echo "${MESSAGE}" >&2
  exit 1
fi

if ! grep -q '"ok":true' "${BODY}"; then
  MESSAGE="health body not ok: ${HEALTH_URL}"
  echo "{\"ok\":false,\"time\":\"${STAMP}\",\"url\":\"${HEALTH_URL}\",\"httpCode\":\"${HTTP_CODE}\",\"body\":$(json_string_file "${BODY}")}" > "${RESULT_FILE}"
  notify_failure "${MESSAGE}"
  rm -f "${BODY}"
  echo "${MESSAGE}" >&2
  exit 1
fi

echo "{\"ok\":true,\"time\":\"${STAMP}\",\"url\":\"${HEALTH_URL}\",\"httpCode\":\"${HTTP_CODE}\"}" > "${RESULT_FILE}"
rm -f "${BODY}"
echo "health ok ${STAMP}"
