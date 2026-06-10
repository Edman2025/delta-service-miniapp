#!/usr/bin/env bash
set -euo pipefail

PORT="${E2E_PORT:-18787}"
BASE_URL="${E2E_BASE_URL:-http://127.0.0.1:${PORT}}"
SERVER_PID=""

export NODE_ENV="${NODE_ENV:-test}"
export USER_TOKEN_SECRET="${USER_TOKEN_SECRET:-e2e-user-token-secret-32-chars-min}"
export ADMIN_TOKEN_SECRET="${ADMIN_TOKEN_SECRET:-e2e-admin-token-secret-32-chars-min}"
export WECHAT_APP_SECRET="${WECHAT_APP_SECRET:-e2e-app-secret-1234567890}"
export WECHAT_MCH_ID="${WECHAT_MCH_ID:-1234567890}"
export WECHAT_PAY_SERIAL_NO="${WECHAT_PAY_SERIAL_NO:-TEST_SERIAL_0001}"
export WECHAT_PAY_NOTIFY_URL="${WECHAT_PAY_NOTIFY_URL:-https://test.example.com/api/pay/wechat/notify}"
if [[ -z "${WECHAT_PAY_PRIVATE_KEY:-}" ]]; then
  export WECHAT_PAY_PRIVATE_KEY=$'-----BEGIN PRIVATE KEY-----\nMIIEvAIBADANBgkqhkiG9w0BAQEFAASCBKYwggSiAgEAAoIBAQDFQzd0o1Bk\n-----END PRIVATE KEY-----'
fi
export WECHAT_PAY_API_V3_KEY="${WECHAT_PAY_API_V3_KEY:-0123456789abcdef0123456789abcdef}"
export WECHAT_REFUND_NOTIFY_URL="${WECHAT_REFUND_NOTIFY_URL:-https://test.example.com/api/pay/wechat/refund/notify}"
export ADMIN_USERNAME="${ADMIN_USERNAME:-e2e_admin}"
export ADMIN_PASSWORD="${ADMIN_PASSWORD:-e2e_admin_password_long}"

cleanup() {
  if [[ -n "${SERVER_PID}" ]] && kill -0 "${SERVER_PID}" 2>/dev/null; then
    kill "${SERVER_PID}" 2>/dev/null || true
    wait "${SERVER_PID}" 2>/dev/null || true
  fi
}
trap cleanup EXIT INT TERM

PORT="${PORT}" node scripts/start-e2e-server.js >/tmp/delta-e2e-server.log 2>&1 &
SERVER_PID="$!"

for _ in $(seq 1 40); do
  if curl -fsS "${BASE_URL}/api/health" >/dev/null 2>&1; then
    E2E_NO_SERVER=1 E2E_BASE_URL="${BASE_URL}" playwright test "$@"
    exit $?
  fi
  sleep 0.5
done

cat /tmp/delta-e2e-server.log >&2 || true
echo "E2E server failed to become ready at ${BASE_URL}" >&2
exit 1
