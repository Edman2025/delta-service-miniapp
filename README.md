# 三角洲行动服务站小程序

项目路径：`/Users/edman_openclaw/Projects/apps/delta-service-miniapp`

## 目录

- `miniprogram/`：微信小程序源码。
- `server/`：Node.js 后端 API 和 PC 管理后台。
- `docs/`：需求文档和竞品逆向文档。
- `design/`：AI 生成的首页和全量 UI 设计图。
- `devtools-screen.png`：微信开发者工具当前打开效果截图。

## 当前已实现

- 首页：战术大厅、快捷入口、活动条、热门任务。
- 分类：服务类型、平台、模式筛选，商品列表和空态。
- 商品详情：服务范围、装备要求、下单须知、售后说明。
- 下单确认：作战信息表单、需求选择、真实订单创建和微信 JSAPI 支付预下单。
- 支付结果：支付状态、订单号、查看订单。
- 订单列表：状态筛选、订单卡片、客服和详情入口。
- 订单详情：状态进度、服务信息、作战信息、服务日志。
- 我的：用户信息、资产、常用功能、平台保障、退出登录。

## 运行方式

已使用微信开发者工具打开：

```bash
/Applications/wechatwebdevtools.app/Contents/MacOS/cli open \
  --project /Users/edman_openclaw/Users/delta-service-miniapp/miniprogram \
  --port 9420 \
  --lang zh
```

## 后端和后台管理

本仓库已加入首版后台系统骨架：

- 后端 API：商品、打手、微信登录、订单、微信支付预下单、支付回调、派单、订单状态、支付流水、操作日志。
- 管理后台：数据看板、订单派单、订单详情、客服内部备注、打手管理、商品管理、操作日志、管理员改密码、管理员账号和 RBAC 角色管理。
- 数据存储：服务器已切换到 PostgreSQL；本地未设置 `DATABASE_URL` 时仍使用 `server/data/db.json` 作为开发 fallback。

启动：

```bash
npm run dev:server
```

后台地址：

```text
http://127.0.0.1:8787/admin
```

后台账号由服务端环境变量和数据文件维护，密码使用 PBKDF2 哈希存储，后台 token 为 12 小时签名 token。后台已支持超级管理员、运营、派单员、客服、财务角色权限。上线前仍需补监控和更细的审计告警。

当前小程序商品、商品详情、打手列表、打手详情、微信登录、下单创建、支付预下单、订单列表和订单详情已请求 `/api/*` 接口。

小程序本地 API 地址默认是：

```text
http://127.0.0.1:8787
```

正式体验版和线上版不能使用本地 HTTP 地址，必须部署 HTTPS API，并在微信公众平台配置 request 合法域名。

部署服务器代码：

```bash
npm run deploy:server
```

部署脚本会排除本地 `server/data`，并恢复服务器共享数据目录 symlink，避免覆盖线上数据。

服务器数据需要定时备份：

```bash
npm run backup:data
```

设置 `DATABASE_URL` 时会使用 `pg_dump` 备份 PostgreSQL；未设置时备份 JSON 文件。线上默认备份目录为 `/opt/delta-service-miniapp/backups`，默认保留 14 天。

执行数据库迁移：

```bash
npm run db:migrate
```

迁移记录写入 `delta_schema_migrations`，当前线上已应用 `001_indexes`。
