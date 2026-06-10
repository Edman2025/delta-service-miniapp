# 微信小程序 E2E 测试

基于 [`miniprogram-automator`](https://developers.weixin.qq.com/miniprogram/dev/devtools/auto/) 的端到端测试，覆盖真实小程序在 IDE 模拟器中的页面交互、API 调用、数据流。

## 模式

| 模式 | 描述 | 适用场景 |
|---|---|---|
| **IDE 模式** | 通过 WebSocket 连接运行中的微信开发者工具 | 本地开发验证 |
| **无 IDE 模式** | 纯静态断言（page 解析、API mock） | CI / 不装 IDE 的环境 |

`miniprogram-automator` **必须**有微信开发者工具运行 + 自动化端口打开。
在没有 IDE 的环境，E2E 会自动 fallback 到静态断言模式。

## 启动 IDE + 自动化端口

```bash
# 1. 启动微信开发者工具
open -a "WechatDeveloperTools" /Users/edman_openclaw/Projects/apps/delta-service-miniapp/miniprogram

# 2. 设置 -> 安全设置 -> 自动化测试 (CLI/Hub) -> 开启"端口"
#    默认端口：9420

# 3. 跑 E2E
cd tests
npm run test:miniapp
```

## 命令

```bash
# 跑所有 E2E
npm run test:miniapp

# 仅静态断言（不需要 IDE）
MINIAPP_SKIP_AUTOMATOR=1 npm run test:miniapp

# 仅 IDE 自动化（跳过静态断言）
MINIAPP_SKIP_STATIC=1 npm run test:miniapp

# 自定义 WebSocket 端口
MINIAPP_AUTOMATOR_PORT=9421 npm run test:miniapp

# 自定义项目路径
MINIAPP_PROJECT_PATH=/abs/path/to/miniprogram npm run test:miniapp
```

## 测试覆盖

| 文件 | 场景 |
|---|---|
| `static.spec.js` | 静态断言：每个 page 文件、JSON 配置、utils、API 函数存在性 |
| `pages.spec.js` | IDE 自动化：首页、商品列表、商品详情、订单、下单、支付结果 |

## 工作原理

### 静态断言模式（无 IDE）

1. 扫描 `miniprogram/pages/*/page.{js,json,wxml,wxss}` 文件存在性
2. 扫描 `miniprogram/utils/*.js` 模块导出
3. 检查 `app.json` 中所有 page 路径都已注册
4. 检查 tabBar 配置完整
5. 解析 page.wxml 中的关键元素（按钮、列表项）
6. 解析 page.js 中的 `data` 默认值

### IDE 自动化模式（需要 IDE）

1. 通过 WebSocket 连接微信开发者工具的自动化端口
2. 等待 IDE 编译完成
3. 在模拟器中打开指定页面：`miniProgram.navigateTo({ url: '/pages/home/home' })`
4. 获取 page：`miniProgram.currentPage()` 或 `miniProgram.getCurrentPage()`
5. 操作元素：`page.$('selector').tap()` / `page.$$('selector')` / `page.data`
6. 断言：`expect(page.data).toMatchObject(...)` / `expect(await page.$('xxx').text()).toContain(...)`

## 注意事项

- 微信开发者工具必须安装并能打开项目（macOS: `/Applications/wechatwebdevtools.app`）
- 自动化端口开启后，每次 IDE 重启后需要重新开启
- 模拟器行为 = 真机预览版，可能有少量 UI 差异
- API 调用会走真实 server（通过 `utils/config.js` 中的 `getApiBaseUrl()`），跑前需启动 server
- E2E 默认不依赖真实 server，只测 UI 渲染；如果 server 不通会跳过依赖接口的用例