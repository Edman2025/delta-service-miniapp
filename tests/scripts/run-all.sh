#!/usr/bin/env bash
# 本地一键全量测试
# 用法：./run-all.sh [--skip-e2e] [--skip-smoke] [--skip-security] [--skip-miniapp]

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$SCRIPT_DIR/.."

SKIP_E2E=0
SKIP_SMOKE=0
SKIP_SECURITY=0
SKIP_MINIAPP=0

for arg in "$@"; do
  case "$arg" in
    --skip-e2e) SKIP_E2E=1 ;;
    --skip-smoke) SKIP_SMOKE=1 ;;
    --skip-security) SKIP_SECURITY=1 ;;
    --skip-miniapp) SKIP_MINIAPP=1 ;;
  esac
done

RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m'

print_section() {
  echo ""
  echo "=========================================="
  echo " $1"
  echo "=========================================="
}

print_success() { echo -e "${GREEN}✓${NC} $1"; }
print_error() { echo -e "${RED}✗${NC} $1"; }
print_warn() { echo -e "${YELLOW}!${NC} $1"; }

print_section "1/5 安装依赖"
npm ci || { print_error "npm ci 失败"; exit 1; }
print_success "依赖安装完成"

print_section "2/5 Jest 单测 + 覆盖率"
npm run test:coverage
print_success "Jest 单测通过"

if [ "$SKIP_SMOKE" -eq 0 ]; then
  print_section "3/5 跨服务冒烟测试"
  npm run test:smoke
  print_success "冒烟测试通过"
else
  print_warn "跳过冒烟测试"
fi

if [ "$SKIP_MINIAPP" -eq 0 ]; then
  print_section "4/5 小程序 E2E"
  npm run test:miniapp:static
  print_success "小程序静态断言通过"
else
  print_warn "跳过程序E2E"
fi

if [ "$SKIP_SECURITY" -eq 0 ]; then
  print_section "5/5 安全扫描"
  npm run test:security
  print_success "安全扫描通过"
else
  print_warn "跳过安全扫描"
fi

if [ "$SKIP_E2E" -eq 0 ]; then
  print_section "[可选] Playwright E2E"
  if [ -d "node_modules/playwright" ] || [ -d "../node_modules/playwright" ]; then
    npm run test:e2e || print_warn "E2E 测试失败（非阻塞）"
  else
    print_warn "playwright 未安装，跳过"
  fi
fi

echo ""
echo "=========================================="
echo -e " ${GREEN}全部测试通过${NC}"
echo "=========================================="