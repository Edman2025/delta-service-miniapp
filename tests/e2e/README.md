# 后台 E2E 测试（Playwright）

针对 [server/admin/](../../server/admin/) 路径的端到端测试。

## 启动

```bash
cd tests
npm install  # 安装 @playwright/test
npx playwright install chromium
npm run test:e2e
```

## 测试覆盖

| 文件 | 场景 |
|---|---|
| `e2e/admin.spec.js` | 健康检查、公开 API、后台登录流程、用户鉴权、RBAC、性能冒烟 |

## 工作原理

`playwright.config.js` 会在测试启动时自动：
1. 用 `node ../server/src/server.js` 启动服务
2. 等待 `http://127.0.0.1:8787/api/health` 返回 200
3. 注入 `ADMIN_USERNAME=e2e_admin`、`ADMIN_PASSWORD=e2e_admin_password` 环境变量
4. 运行 E2E 测试
5. 测试结束后自动停止服务

## 手动跳过自动启动

如果服务已经在跑，可设置 `E2E_NO_SERVER=1` 跳过自动启动：

```bash
E2E_NO_SERVER=1 npm run test:e2e
```

## 使用其他 URL

```bash
E2E_BASE_URL=http://staging.example.com:8787 npm run test:e2e
```

## 报告

```bash
# HTML 报告
npx playwright show-report

# 详细日志
npm run test:e2e -- --reporter=list
```
