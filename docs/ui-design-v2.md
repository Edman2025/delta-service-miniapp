# UI 设计稿 V2 - 三角洲护航三端模拟器

## 0. 文档信息

| 项目 | 内容 |
|---|---|
| 文档版本 | v2.0 |
| 创建时间 | 2026-06-09 |
| 设计稿来源 | https://delta-escort-operator-poster-060815539i7.shareyourhtml.com/ |
| 设计稿形式 | 单 HTML 文件模拟器（约 2700 行 CSS + 700 行 JS） |
| 主题风格 | 军事战术风（深墨绿 + 琥珀橙 + 荧光绿 HUD） |
| 覆盖范围 | 老板端 + 护航端 + 后台端三端模拟 |
| 关联文档 | [delta-service-miniapp-v2-prd.md](./delta-service-miniapp-v2-prd.md) · [ui-gap-audit.md](./ui-gap-audit.md) · [production-development-plan.md](./production-development-plan.md) |

> 本文档作为 v2 设计稿的**唯一权威规范**，后续前端实现、UI 评审、新增页面、视觉一致性检查一律以本文档为准。

---

## 1. 产品架构

### 1.1 三端架构

设计稿采用**三端独立账号**模式，与当前项目（仅老板端 + 后台）的双端架构不同，需要在后续版本中拆出**护航端小程序**。

| 端口 | 用户角色 | 核心场景 | Tab 数 |
|---|---|---|---|
| **老板端** | 客户（玩家） | 看商品、选护航、下单、沟通、发视频、评价 | 5 |
| **护航端** | 打手 / 陪玩 | 接单、押金管理、发布高光视频、组队沟通 | 5 |
| **后台端** | 平台运营 / 派单员 / 客服 / 财务 | 投诉处理、视频审核、财务流水、平台配置 | 5 |

> 注：真实上线时三端必须使用**不同权限账号**登录；演示版中三端模拟在同一个 HTML 文件内通过角色选择器切换。

### 1.2 三端 Tab 结构

#### 老板端

| 顺序 | Tab ID | 图标 | 名称 | 说明 |
|---|---|---|---|---|
| 1 | `home` | ⌂ | 首页 | 战术大厅，点单入口 |
| 2 | `escorts` | ▦ | 护航 | 护航商城，打手列表 |
| 3 | `orders` | ▣ | 订单 | 订单中心，状态筛选 |
| 4 | `messages` | 聊 | 消息 | 订单沟通、系统通知 |
| 5 | `mine` | ● | 我的 | 个人中心、资产、设置 |

#### 护航端

| 顺序 | Tab ID | 图标 | 名称 | 说明 |
|---|---|---|---|---|
| 1 | `hHome` | 控 | 控制台 | 接单数据、排行榜、简介 |
| 2 | `hOrders` | 单 | 接单 | 接单大厅、待开始、材料提交 |
| 3 | `hVideos` | ▶ | 视频 | 我的高光视频 |
| 4 | `hMessages` | 聊 | 消息 | 与老板的沟通 |
| 5 | `hMine` | 我 | 我的 | 账号、押金、提现 |

#### 后台端

| 顺序 | Tab ID | 图标 | 名称 | 说明 |
|---|---|---|---|---|
| 1 | `aHome` | 总 | 总览 | 数据看板、待办 |
| 2 | `aOrders` | 单 | 订单 | 投诉单、炸单仲裁、证据链 |
| 3 | `aVideos` | 审 | 视频 | 视频审核、通过/下架/奖励 |
| 4 | `aMessages` | 聊 | 消息 | 平台通知 |
| 5 | `aSettings` | 设 | 设置 | 平台配置项 |

---

## 2. 视觉系统

### 2.1 色板（CSS 变量）

设计稿采用**军绿+琥珀+荧光绿**三色体系，与 v1 PRD 的青绿色调有明显差异。

```css
:root {
  /* 基础背景 */
  --bg: #060706;            /* 全局最深背景 */
  --panel: #11130f;         /* 面板 */
  --panel2: #1a1d16;        /* 次级面板 */
  --line: rgba(190, 205, 171, .22);  /* 通用描边（沙色低透明）*/

  /* 强调色 */
  --green: #b9f56d;         /* 主强调荧光草绿（CTA/激活态/品牌色）*/
  --orange: #f6b442;        /* 琥珀橙（价格/标识/高光）*/
  --red: #ff5f4f;           /* 警示色（违规/驳回）*/

  /* 文字 */
  --text: #f3f0df;          /* 正文（米白偏暖）*/
  --muted: #a3a997;         /* 次级文字（沙绿）*/
  --sand: #c9bf91;          /* 沙色（描边/分割线）*/

  /* 辅助 */
  --steel: #59604f;         /* 钢灰 */
  --coal: #090a08;          /* 炭黑 */
  --olive: #333824;         /* 橄榄绿 */
}
```

#### 色板对比（v1 PRD vs v2 设计稿）

| 用途 | v1 PRD | v2 设计稿 | 差异说明 |
|---|---|---|---|
| 主强调色 | `#35D0A5`（青绿）| `#b9f56d`（荧光草绿）| **更亮、更有战术感** |
| 价格色 | `#D7B56D`（琥珀）| `#f6b442`（橙）| **更暖、对比更强** |
| 正文 | `#E6EEE9`（冷白）| `#f3f0df`（米白）| **更暖，符合军事纸张感** |
| 警示 | `#FF6B4A` | `#ff5f4f` | 基本一致 |
| 主背景 | `#0E1311` | `#060706` | **更深、更黑** |

> 建议：以 v2 色板为准，v1 PRD 中所有色值同步更新。

### 2.2 字体

| 用途 | 字号 | 字重 | 字体 |
|---|---|---|---|
| 导航标题 | 19-21px | 950 | -apple-system, BlinkMacSystemFont, "PingFang SC", "Microsoft YaHei" |
| Hero 标题 | 28-30px | 950 | 同上 |
| 区块标题 | 17-18px | 950 | 同上 |
| 商品名 | 15-16px | 850-950 | 同上 |
| 正文 | 12-13px | 750-850 | 同上 |
| 注释 | 11px | 750-800 | 同上 |
| 价格 | 20-28px | 950 | 同上 |

### 2.3 圆角

设计稿统一使用**小圆角**（3-4px），与 v1 PRD 的 6-8px 圆角不同。

| 元素 | 圆角 |
|---|---|
| 卡片 | 7-8px |
| 按钮 | 3-4px |
| Pill 标签 | 3-4px |
| 输入框 | 4-7px |
| 头像 | 4px（方角）或 50%（原型）|

### 2.4 间距

| 层级 | 间距 |
|---|---|
| 卡片之间 | 12-14px |
| 卡片内边距 | 14-18px |
| 区块标题上下 | 20-24px |
| 按钮高度 | 32-34px（小）/ 50px（输入）|

---

## 3. 通用组件

### 3.1 导航栏（`.nav`）

```
┌────────────────────────────────────────────┐
│ [▮▮▮]  战术大厅 / TACTICAL OPS   [⌕搜索] [☏客服] │
└────────────────────────────────────────────┘
```

- 高度：72px（含状态栏）
- 背景：`linear-gradient(180deg, rgba(11,12,9,.98), rgba(20,22,15,.9))` + 1px 沙色描边
- 标题区含主标题（19px）+ 副标题（9px，全大写英文）
- 右侧按钮：1px 描边、3px 圆角、32px 高、内阴影

### 3.2 Hero 卡片（`.hero`）

- 高度：186px
- **使用游戏宣传图作为背景**，叠加深色遮罩（0.08 → 0.58 → 0.88 渐变）
- 右上角 72×72px **雷达 HUD 圆环**（双十字线）
- 左侧 62×62px 方形头像（圆角 4px + 荧光绿描边）
- 主标题：30px / 米白 / 多重 text-shadow

### 3.3 商品卡（`.product`）

```
┌──────────────────────┐
│ ┌──────────────────┐ │
│ │      ▵ (icon)    │ │  ← 14x14px 网格 + 14x14 橙色 L 角
│ └──────────────────┘ │
│ 商品名（15px/950）     │
│ [热销][烽火][快派]    │
│ ⚡ 服务描述           │
│ ◷ 预计耗时           │
│ ¥288        已服务 23w │
└──────────────────────┘
```

- 高度：192px，最小宽度 1/2
- 缩略图：70px 高 + 14px 网格背景 + 雷达圆环装饰
- 标签：3px 圆角 + 12% 透明背景
- 价格：20px / 橙色 / text-shadow

### 3.4 护航卡（`.escort-card`）

- 头像 62×62px 方形（荧光绿描边 + 8px 网格 + 荧光绿文字）
- 等级 Pill（S 级为橙色，其余为默认绿）
- 状态 Pill（可接单=绿，可预约=灰，忙碌=灰）
- 性别 Pill（男陪/女陪，灰色）
- 显示**段位 + 干员 + 战绩**三行 meta
- 语音介绍按钮（带秒数 Pill）
- 底部：橙色时薪 + 绿色下单按钮

### 3.5 订单卡（`.order-row`）

- 缩略图 62×62px
- 标题 15px
- 价格 右上角 橙色
- 状态 Pill
- 操作按钮组（联系护航 / 订单详情 / 去评价）

### 3.6 视频卡（`.video-card`）

```
┌──────────────────────────┐
│ ┌──────────────────────┐ │
│ │      ▶ (播放按钮)    │ │  ← 126px 高 + 16px 网格
│ └──────────────────────┘ │
│ [标签][角色][地图]        │
│ 视频标题（16px）          │
│ 视频描述（muted 12px）    │
│ 作者 · 来源 · 播放 · 点赞 │
│ [点赞 128] [评论] [分享]  │
└──────────────────────────┘
```

- 视频缩略图：126px 高 + 网格背景 + 居中圆形播放按钮
- Pill 行：3 个标签
- 点赞按钮：已点赞=绿色 primary，未点赞=灰 secondary

### 3.7 TabBar（`.tabbar`）

- 5 列均分，背景：深绿+模糊
- 激活态：橙色高亮文字 + **顶部 3px 橙绿渐变条**
- 激活态背景：`linear-gradient(180deg, rgba(246,180,66,.10), rgba(185,245,109,.045))`

### 3.8 Modal（底部弹层）

- 圆角：上方 8px，下方 0
- 背景：深色 + 内描边
- 遮罩：黑色 68% + `backdrop-filter: blur(3px)`

### 3.9 Toast

- 居中底部
- 1px 橙色描边
- 深绿渐变背景 + 阴影

---

## 4. 老板端页面

### 4.1 登录页

- 角色选择器（老板/护航/后台 三选一）
- 账号 + 验证码表单
- 默认账号提示（老板=Z总，护航=青锋，后台=admin）

### 4.2 首页（`home`）

模块顺序：

1. **Hero**：老板点单台 + "● 快速派单中" Pill
2. **搜索条**：占左侧，右侧扫描图标
3. **快捷入口**（5 列）：端游护航 / 手游护航 / 保险箱 / 任务代打 / 陪玩指导
4. **活动卡 1**（玩家社区）：进入视频广场
5. **活动卡 2**（赛季更新）：新赛季护航计划
6. **热门任务**（双列 2 个商品卡）
7. **保障条**：纯绿队伍 / 快速派单 / 售后保障

### 4.3 护航商城（`escorts`）

- 顶部搜索框（昵称/地图/打法）
- 筛选 Tabs：全部 / 普通 / 机密 / 绝密 / 教学 / 保底
- 商城头：护航商城 + 在线 37
- 护航卡列表（多张）

### 4.4 订单中心（`orders`）

- 状态 Tabs：全部 / 进行中 / 待评价 / 已完成 / 售后
- 订单卡列表
- 履约规则说明

### 4.5 消息（`messages`）

- 订单消息（按订单聚合）
- 系统通知列表

### 4.6 我的（`mine`）

- 用户卡：头像 + 昵称 + ID + 认证状态
- 4 列订单状态入口
- 常用服务（3×3 网格）：
  - 我的收藏 / 优惠券 / 精彩视频 / 发布高光
  - 护航入驻 / 联系客服 / 服务规则 / 售后中心
- 平台声明（合规经营 + 风险告知）

### 4.7 护航详情（`detail`）

- 返回按钮
- 头部：头像 + 名称 + 等级 + 性别 + 状态 + 评分 + 简介
- **个人介绍卡**：ID / 最高段位 / 国服榜 / 干员 / 地图 / 战绩 / 特色
- **能力标签卡**（2 列规格网格）：擅长地图、定位、服务价格、历史服务、后台状态、展示状态
- **服务规则卡**
- 底部按钮：收藏护航 / 立即下单

### 4.8 商品详情（`product`）

- 头部：icon + 商品名 + 标签 + 描述 + 耗时 + 服务数
- 服务内容卡：适合地图、服务类型、参考价格、交付标准
- 下单说明卡 + 标签
- 底部按钮：选择护航 / 立即下单

### 4.9 功能页（`page`）

通过 `openPage(page, payload)` 跳转的次级页面：

| Page | 说明 |
|---|---|
| `orderDetail` | 订单进度（3 步时间线）|
| `review` | 评价（五星好评 / 申请售后）|
| `orderChat` | 订单聊天 |
| `favorites` | 我的收藏（护航列表）|
| `coupons` | 优惠券 |
| `videos` | 视频广场 |
| `join` | 护航入驻申请 |
| `service` | 联系客服 |
| `rules` | 服务规则 |
| `afterSale` | 售后中心 |

---

## 5. 护航端页面

### 5.1 控制台（`hHome`）

- Hero：青锋 S 级护航 + 押金正常 + 绝密考已过
- 指标卡（3 列）：今日收入 / 今日接单 / 评分
- 护航排行榜（双榜：接单金额榜 / 接单量榜）
- 当前个人简介卡
- 快捷入口：接单大厅 / 重考双考 / 押金罚款 / 我的视频 / 组队沟通
- 接单限制说明

### 5.2 接单（`hOrders`）

- 商城头：护航接单台 + "在线"
- 订单列表：联系老板 / 提交材料 / 找客服
- 结算规则说明

### 5.3 视频（`hVideos`）

- 护航高光中心说明
- 发布高光 / 看广场
- 我的视频列表

### 5.4 消息（`hMessages`）

- 与老板的聊天列表
- 系统通知（接单金额榜排名 / 组长消息 / 后台审核）

### 5.5 我的（`hMine`）

- 用户卡：青锋 S 级护航 + 男陪 + 绝密/教学双考 + 押金正常
- 我的个人简介
- 护航账号服务：重考报名 / 押金罚款 / 高光视频 / 组队沟通 / 个人简介 / 收入提现
- 护航规则

---

## 6. 后台端页面

### 6.1 总览（`aHome`）

- Hero：平台后台
- 指标卡：今日 GMV / 待处理投诉 / 待审视频
- 护航简介卡（青锋提交）
- 快捷入口：订单投诉 / 视频审核 / 上架管理 / 财务流水 / 小组管理
- 管理提醒

### 6.2 订单（`aOrders`）

- 商城头：订单/投诉后台
- 工单列表：炸单投诉 / 视频内容审核 / 押金不足预警
- 操作：指派 / 证据链 / 通知老板

### 6.3 视频审核（`aVideos`）

- 视频审核说明
- 视频列表：通过 / 奖励 / 下架

### 6.4 消息（`aMessages`）

- 平台通知

### 6.5 设置（`aSettings`）

- 平台配置项列表：
  - VIP 等级权益
  - 挑选护航门槛
  - 会员日优惠券
  - 打手押金 150
  - 重考押金 10
  - 敏感词/联系方式拦截
  - 出红奖励
  - 视频推广奖励
  - 周六管理层会议

---

## 7. 数据模型（新增）

设计稿引入了 PRD 中未明确的新数据字段，需要在后续数据模型中补充。

### 7.1 护航（worker）扩展字段

| 字段 | 类型 | 说明 |
|---|---|---|
| `profileId` | string | 护航资料 ID |
| `peakRank` | string | 最高段位（如"三角洲巅峰"）|
| `nationalRank` | string | 国服榜排名 |
| `operators` | string | 擅长干员（疾风, 红狼, 露娜）|
| `record` | string | 战绩描述 |
| `feature` | string | 护航特色 |
| `voiceUrl` | string | 语音介绍音频 |
| `voiceDuration` | number | 语音时长（秒）|
| `gender` | enum | 男陪 / 女陪 |
| `review` | enum | 已上架 / 待后台上架 / 未审核 |
| `deposit` | number | 押金（默认 150）|
| `examStatus` | object | 考试状态（绝密/教学）|
| `ranking` | object | 排行榜（金额/单量/趋势）|

### 7.2 视频（video）新表

| 字段 | 类型 | 说明 |
|---|---|---|
| `id` | string | 视频 ID |
| `author` | string | 作者昵称 |
| `role` | enum | 护航账号 / 老板账号 |
| `map` | string | 地图 |
| `title` | string | 视频标题 |
| `desc` | string | 视频描述 |
| `likes` | number | 点赞数 |
| `views` | number | 播放数 |
| `tag` | string | 标签（绝密高光/老板投稿/教学复盘）|
| `source` | string | 来源（示例视频/相册上传）|
| `status` | enum | 待审核 / 通过 / 下架 |
| `rewarded` | boolean | 是否已发推广奖励 |

### 7.3 工单（ticket）新表

| 字段 | 类型 | 说明 |
|---|---|---|
| `id` | string | 工单号（C001/V002/D003）|
| `title` | string | 工单标题 |
| `meta` | string | 详情描述 |
| `status` | enum | 跟进中 / 待审核 / 风控 / 已完成 |
| `assignee` | string | 指派人 |
| `evidence` | array | 证据链（订单 ID、录像 URL 等）|
| `relatedOrderId` | string | 关联订单 |

### 7.4 聊天（chat）新表

| 字段 | 类型 | 说明 |
|---|---|---|
| `id` | string | 消息 ID |
| `orderId` | string | 关联订单 |
| `from` | enum | boss / hitter / admin / system |
| `name` | string | 发送者昵称 |
| `text` | string | 消息内容 |
| `time` | string | 时间 |

### 7.5 押金（deposit）新表

| 字段 | 类型 | 说明 |
|---|---|---|
| `workerId` | string | 护航 ID |
| `amount` | number | 当前押金 |
| `status` | enum | 正常 / 不足 / 已扣罚 |
| `threshold` | number | 押金阈值（默认 150）|
| `updatedAt` | string | 更新时间 |

### 7.6 考试（exam）新表

| 字段 | 类型 | 说明 |
|---|---|---|
| `workerId` | string | 护航 ID |
| `secret` | enum | 未考 / 考过 / 过期 |
| `teaching` | enum | 未考 / 考过 / 过期 |
| `lastExamAt` | string | 上次考试时间 |
| `expireAt` | string | 过期时间（30 天）|

---

## 8. 接口新增

### 8.1 老板端

| Method | Path | 说明 |
|---|---|---|
| GET | `/api/messages` | 消息列表（订单消息 + 系统通知）|
| GET | `/api/videos` | 视频广场列表 |
| POST | `/api/videos` | 发布视频 |
| POST | `/api/videos/{id}/like` | 点赞/取消点赞 |
| GET | `/api/coupons` | 优惠券列表 |
| GET | `/api/orders/{id}/chat` | 订单聊天记录 |
| POST | `/api/orders/{id}/chat` | 发送聊天消息 |
| POST | `/api/orders/{id}/review` | 提交评价 |
| POST | `/api/orders/{id}/after-sale` | 申请售后 |
| GET | `/api/escorts/favorites` | 收藏的护航 |
| POST | `/api/escorts/{id}/favorite` | 收藏 |
| DELETE | `/api/escorts/{id}/favorite` | 取消收藏 |

### 8.2 护航端

| Method | Path | 说明 |
|---|---|---|
| GET | `/api/hitter/dashboard` | 控制台数据（今日收入/接单/评分）|
| GET | `/api/hitter/ranking` | 排行榜（金额/单量）|
| GET | `/api/hitter/orders` | 接单列表 |
| POST | `/api/hitter/orders/{id}/accept` | 接单 |
| POST | `/api/hitter/orders/{id}/reject` | 拒单 |
| POST | `/api/hitter/orders/{id}/submit` | 提交材料 |
| GET | `/api/hitter/profile` | 个人简介 |
| PUT | `/api/hitter/profile` | 更新简介 |
| POST | `/api/hitter/profile/voice` | 上传语音 |
| GET | `/api/hitter/deposit` | 押金状态 |
| GET | `/api/hitter/exam` | 考试状态 |
| POST | `/api/hitter/exam/apply` | 申请重考 |
| POST | `/api/hitter/withdraw` | 提现申请 |

### 8.3 后台端

| Method | Path | 说明 |
|---|---|---|
| GET | `/api/admin/tickets` | 工单列表 |
| POST | `/api/admin/tickets/{id}/assign` | 指派工单 |
| GET | `/api/admin/videos/pending` | 待审视频 |
| POST | `/api/admin/videos/{id}/approve` | 通过 |
| POST | `/api/admin/videos/{id}/reject` | 下架 |
| POST | `/api/admin/videos/{id}/reward` | 发放奖励 |
| GET | `/api/admin/finance` | 财务流水 |
| GET | `/api/admin/groups` | 小组列表 |
| GET | `/api/admin/settings` | 平台配置 |
| PUT | `/api/admin/settings/{key}` | 更新配置 |

---

## 9. 与现有项目差异

### 9.1 功能差异

| 功能 | 当前项目 | v2 设计稿 | 优先级 |
|---|---|---|---|
| 老板端 | ✅ 完成 | ✅ 完成 | — |
| 后台管理 | ✅ 完成 | ✅ 完成 | — |
| **护航端 App** | ❌ 无 | ✅ 完成 | P0 |
| **消息 Tab** | ❌ 无 | ✅ 完成 | P0 |
| **视频广场** | ❌ 无 | ✅ 完成 | P1 |
| 评价系统 | ⚠️ 占位 | ✅ 完成 | P1 |
| 押金管理 | ❌ 无 | ✅ 完成 | P1 |
| 考试/重考 | ❌ 无 | ✅ 完成 | P2 |
| 语音介绍 | ❌ 无 | ✅ 完成 | P2 |
| 排行榜 | ❌ 无 | ✅ 完成 | P2 |
| 提现申请 | ❌ 无 | ✅ 完成 | P2 |
| 视频推广奖励 | ❌ 无 | ✅ 完成 | P2 |
| 工单系统 | ⚠️ 部分（订单备注）| ✅ 完成 | P1 |

### 9.2 视觉差异

| 维度 | 当前项目 | v2 设计稿 | 改动工作量 |
|---|---|---|---|
| 主色 `#35D0A5` | 已用 | 改为 `#b9f56d` | 小（全量替换 CSS 变量）|
| 价格色 `#D7B56D` | 已用 | 改为 `#f6b442` | 小 |
| 卡片圆角 6-8px | 已用 | 改为 3-4px | 中（影响所有 wxss）|
| 卡片强调 | 1px 描边 | 1px 描边 + 左侧 4px 绿条 + 顶部 1px 橙色渐变 | 中 |
| 角标装饰 | 无 | 右上角 14×14 L 形橙色 | 小 |
| 背景 | 纯色 | 游戏宣传图（多张）| 大（需准备 5+ 张图）|
| HUD 圆环 | 无 | 雷达圆环 + 网格 | 中（CSS 伪元素）|

### 9.3 资源缺口

| 资源 | 数量 | 优先级 |
|---|---|---|
| 游戏宣传图（首页/护航/订单/消息/我的）| 5 张 | P0 |
| 玩家头像 | 10+ 张 | P1 |
| 商品缩略图 | 20+ 张 | P1 |
| 视频封面图 | 5+ 张 | P2 |

---

## 10. 实施路线图

### Phase 1：色板与基础组件升级（P0）
- [ ] 全量替换 CSS 变量（主色 / 价格色 / 圆角）
- [ ] 升级 `.card` 样式（左侧绿条 + 顶部渐变 + L 角标）
- [ ] 升级 `.hero` 样式（增加 HUD 圆环 + 准备背景图）
- [ ] 升级 `.product` / `.escort-card` / `.order-row` 视觉

### Phase 2：消息 Tab（P0）
- [ ] 新增 `pages/messages/messages` 页面
- [ ] 接入 `/api/messages` 接口
- [ ] 订单消息 + 系统通知双模块
- [ ] app.json Tab 顺序调整

### Phase 3：护航端小程序（P0）
- [ ] 新建 `miniprogram-hitter/` 工程
- [ ] 复用当前 API + 数据模型
- [ ] 实现 5 个 Tab + 详情页 + 功能页
- [ ] RBAC 角色：`hitter`

### Phase 4：视频广场（P1）
- [ ] 新增 `videos` 表 + 接口
- [ ] 新增 `pages/videos/videos` 页面
- [ ] 发布视频弹层（接入相册/录像）
- [ ] 点赞 / 评论 / 分享

### Phase 5：评价 + 售后（P1）
- [ ] `order.review` 字段
- [ ] 评价弹层（5 星 + 标签 + 文字）
- [ ] 售后工单流程

### Phase 6：押金 / 考试 / 提现（P2）
- [ ] 护航端 `deposit` / `exam` / `withdraw` 接入
- [ ] 排行榜接口
- [ ] 后台押金预警

### Phase 7：工单系统（P1）
- [ ] 后台 `tickets` 列表 + 详情
- [ ] 证据链 + 仲裁流程
- [ ] 通知老板能力

### Phase 8：视觉打磨（P2）
- [ ] 准备 5+ 张游戏宣传图作为背景
- [ ] 准备玩家头像库
- [ ] 商品图统一替换

---

## 11. 验收清单

每个阶段实施完成后，对照以下清单验收：

- [ ] 色板与设计稿 CSS 变量一致
- [ ] 所有卡片圆角 ≤ 8px
- [ ] 关键卡片有 4px 左侧绿条
- [ ] 关键卡片有顶部 1px 橙色渐变
- [ ] 商品卡有右上角 L 形角标
- [ ] 状态 Pill 颜色映射正确
- [ ] 价格色统一为 `#f6b442`
- [ ] TabBar active 状态有顶部 3px 渐变条
- [ ] 模态弹层有 backdrop-filter blur
- [ ] Toast 位置和样式符合规范

---

## 12. 附录

### 12.1 参考资源

- 设计稿源 URL：https://delta-escort-operator-poster-060815539i7.shareyourhtml.com/
- 设计稿截图：可使用 `curl` 下载完整 HTML 文件至本地
- 背景图来源：`https://game.gtimg.cn/images/dfm/cp/a20240906main/`（腾讯三角洲行动官方）
- 已存项目设计图：[`design/ig_0bee646f8bbe03e6016a01f923de588191a90aee3c4347e0c9.png`](../design/ig_0bee646f8bbe03e6016a01f923de588191a90aee3c4347e0c9.png) · [`design/ig_0bee646f8bbe03e6016a01fa427d6c8191a76d8a73ec3ea23f.png`](../design/ig_0bee646f8bbe03e6016a01fa427d6c8191a76d8a73ec3ea23f.png)

### 12.2 关键 CSS 类名清单

```
.nav / .nav-title / .nav-btn / .mark
.scroll / .card / .hero / .campaign
.search / .scan
.quick / .section / .grid2
.product / .thumb / .tags / .price / .served
.escort-card / .avatar
.order-row / .mini / .order-price / .order-actions / .small-btn
.video-card / .video-thumb / .video-meta / .video-actions
.mall-head / .online
.guarantee / .rule / .list / .list-row
.detail / .detail-head / .back / .spec / .spec-grid / .spec-item
.modal-mask / .modal / .form / .bottom-actions
.toast / .pill / .pill.gray / .pill.orange / .pill.red
.primary / .secondary / .cta / .order-btn
.tabbar / .tabitem / .tabitem.active
.tabs / .role-grid / .metric-grid / .metric
.service-grid / .svc / .svc button
.order-icons / .empty
.coupon / .notice / .info-page / .profile
.introCard / .voicePlayer
```

### 12.3 图标字符（设计稿使用）

| 字符 | 用途 |
|---|---|
| ⌂ | 首页 |
| ▦ | 护航 |
| ▣ | 订单 / 保险箱 |
| 聊 | 消息 |
| ● | 我的 |
| ▵ | 阶段任务 / 三角形 |
| ◎ | 端游 / 圆环 |
| ▯ | 手游 |
| ☑ | 任务代打 |
| ☏ | 陪玩 / 客服 |
| ◇ | 列表图标 |
| ★ | 评价 |
| ☆ | 待评价 |
| ✓ | 已完成 |
| ▶ | 视频 / 播放 |
| ♡ | 收藏 |
| 券 | 优惠券 |
| 拍 | 发布高光 |
| ＋ | 入驻 |
| 规 | 服务规则 |
| 盾 | 售后 / 纯绿 |
| ⚡ | 快速 |
| ◷ | 时间 |
| 兵 | 护航默认头像 |
| 侦 | 侦察位 |
| 教 | 教练位 |
| 盾 | 保护位 |
| 控 | 控制台 |
| 单 | 接单 |
| 审 | 视频审核 |
| 总 | 后台总览 |
| 设 | 后台设置 |
| 裁 | 仲裁 |
| 押 | 押金 |
| 考 | 考试 |
| 介 | 简介 |
| 钱 | 提现 |
| 群 | 组队 |
| 财 | 财务 |
| 组 | 小组 |
| 护 | 上架管理 |
