# P0 + P1 + P2 + E2E + 冒烟测试

基于 Jest + supertest + Playwright 的多层级服务端测试套件，覆盖 docs/test-cases.md 中的全部 P0/P1/P2 用例 + 跨服务冒烟 + 后台 E2E。

## 快速开始

```bash
cd tests
npm install

# 跑全部 Jest 单测
npm test

# 跑覆盖率
npm run test:coverage

# 跑 Playwright E2E（自动启动 server）
npm run test:e2e

# 跑跨服务冒烟（自动启动 server）
npm run test:smoke
```

## 测试套件清单

### Jest 单测（15 文件 / 193 用例）

#### P0 阻塞上线（9 文件 / 105 用例）

| 文件 | 覆盖范围 | 用例数 |
|---|---|---|
| `health.test.js` | 健康检查、404 兜底 | 4 |
| `auth.test.js` | 微信登录、Token 校验、用户隔离 | 12 |
| `product.test.js` | 商品列表、详情、上下架 | 6 |
| `worker.test.js` | 打手列表、详情、状态字段 | 8 |
| `order.test.js` | 订单 CRUD、状态机、用户隔离 | 19 |
| `payment.test.js` | 微信支付预下单、回调验签 | 4 |
| `refund.test.js` | 退款金额边界、状态机、幂等、权限 | 17 |
| `log.test.js` | 日志列表、分页、搜索、权限 | 12 |
| `admin.test.js` | 后台登录、RBAC、管理员 CRUD、看板 | 23 |

#### P1 重要功能（5 文件 / 73 用例）

| 文件 | 覆盖范围 | 用例数 |
|---|---|---|
| `admin-worker-p1.test.js` | 后台打手编辑、新建、上下架 | 15 |
| `admin-product-p1.test.js` | 后台商品编辑、新建、图片更新 | 14 |
| `admin-order-p1.test.js` | 后台派单、备注、状态机、搜索 | 18 |
| `log-p1.test.js` | 日志高级搜索、options、导出、退款链路追溯 | 13 |
| `order-p1.test.js` | 预约下单、时间倒序、并发、详情快照 | 13 |

#### P2 边缘场景（1 文件 / 18 用例）

| 文件 | 覆盖范围 | 用例数 |
|---|---|---|
| `edge-cases-p2.test.js` | 视觉降级、SQL 注入、限流、价格边界 | 18 |

### Playwright E2E（1 文件 / 11 用例）

| 文件 | 覆盖范围 | 用例数 |
|---|---|---|
| `e2e/admin.spec.js` | 后台登录流程、API 鉴权、RBAC、性能冒烟 | 11 |

### 跨服务冒烟（1 脚本 / 20 步骤）

| 文件 | 覆盖范围 | 步骤 |
|---|---|---|
| `smoke/cross-service-smoke.js` | 健康检查 → 登录 → 下单 → 派单 → 状态流转 → 退款 → RBAC → 限流 | 20 |

## 覆盖率

```bash
npm run test:coverage
```

**当前覆盖**（server.js + store.js）：

| 文件 | % Stmts | % Branch | % Funcs | % Lines |
|---|---|---|---|---|
| server.js | 73.91 | 73.62 | 80.00 | 73.91 |
| store.js | 57.46 | 36.36 | 62.50 | 57.46 |
| **All** | **72.05** | **72.11** | **76.74** | **72.05** |

**阈值（jest.config.js 强制）**：

- 全局：`branches≥65%, functions≥75%, lines≥70%, statements≥70%`
- 任一指标低于阈值 → 测试失败

## 按模块运行

```bash
# 单测
npm run test:p0
npm run test:p1
npm run test:p2
npm run test:auth
npm run test:product
npm run test:order
npm run test:order-p1
npm run test:payment
npm run test:refund
npm run test:log
npm run test:log-p1
npm run test:admin
npm run test:admin-worker-p1
npm run test:admin-product-p1
npm run test:admin-order-p1
npm run test:edge-p2
npm run test:health

# E2E + 冒烟
npm run test:e2e            # Playwright 后台 E2E
npm run test:e2e:headed     # 浏览器可见模式
npm run test:smoke          # 跨服务冒烟
```

## 工作原理

### Jest 单测

1. **Global setup** (`setup/global-setup.js`)：注入测试环境变量 + 从 seed 初始化 `db.json`
2. **测试运行**：通过 `createApp()` 获取 HTTP server 实例，supertest 注入请求
3. **数据库隔离**：每个 `beforeEach` 调用 `resetDb()` 重置数据
4. **Global teardown** (`setup/global-teardown.js`)：清理测试数据文件
5. **覆盖率**：v8 模式（super-agent 兼容）+ 全局阈值检查

### Playwright E2E

1. **webServer 配置**：自动启动 `node ../server/src/server.js`
2. 等待 `/api/health` 返回 200 后开始运行
3. 通过 `playwright-report/` 输出 HTML 报告
4. 失败时自动截图 + 录像

### 跨服务冒烟

1. 备份 `server/data/db.json` 到 `db.json.smoke.bak`
2. 重写 db.json 为 seed 数据
3. spawn 服务子进程（独立 env，端口 8787）
4. 等待 `/api/health` 就绪
5. 串行执行 20 步业务链路
6. 测试结束停止服务 + 还原 db.json
7. 任一失败 → 退出码 1

## 关键工具函数

`tests/helpers/test-utils.js`：

- `get/post/put/del` - 简化的请求方法
- `expectOk/expectError` - 断言工具
- `makeUserToken/makeAdminToken` - 生成测试 token
- `loginAdmin` - 登录管理员获取真实 token
- `setupTestUser` - 在 db.json 创建测试用户
- `resetDb/getDb` - 数据重置 / 获取

## CI 集成示例（GitHub Actions）

```yaml
- name: 单测
  run: cd tests && npm test

- name: 覆盖率
  run: cd tests && npm run test:coverage

- name: 冒烟
  run: cd tests && npm run test:smoke
  env:
    ADMIN_USERNAME: ci_admin
    ADMIN_PASSWORD: ci_admin_password_32_chars

- name: E2E
  run: cd tests && npm run test:e2e
  env:
    E2E_NO_SERVER: 1
    E2E_BASE_URL: http://127.0.0.1:8787
```

## 注意事项

1. 测试使用 `server/data/db.json` 作为存储（与生产环境隔离）
2. 微信支付预下单需要私钥，测试私钥为示例，正式跑需替换
3. 部分用例依赖实际微信 API（登录、支付），失败属正常
4. 跑测试前确保 `server/data/` 目录可写
5. 测试使用 `NODE_ENV=test` 标志，server.js 在该环境下会 mock 微信请求和签名
6. v8 覆盖率对 supertest 注入请求的路径有效
