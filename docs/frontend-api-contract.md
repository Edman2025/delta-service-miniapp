# 前台 API 契约草案

本文档记录小程序前台当前依赖的数据接口。当前实现位于 `miniprogram/utils/api.js`，已切换为请求正式后端接口；本地静态数据仅保留筛选枚举和兜底展示字段，不再创建 mock 订单或模拟支付成功。

## 1. 商品

### 1.1 获取商品列表

`GET /api/products`

返回：

```json
{
  "items": [
    {
      "id": 32072,
      "name": "33三阶段任务（不包损）",
      "desc": "三阶段任务护航，快速派单，纯绿队伍。",
      "price": 288,
      "sales": "23.4w",
      "type": "护航",
      "platform": "端游",
      "mode": "烽火地带",
      "tags": ["端游", "烽火地带", "快速派单"],
      "image": "/images/slices/product-stage.png",
      "guarantee": "不包损",
      "duration": "预计 1-2 小时"
    }
  ]
}
```

### 1.2 获取商品详情

`GET /api/products/{id}`

在列表字段基础上增加：

- `serviceScope`
- `requirement`
- `riskRule`
- `refundRule`
- `afterSaleRule`
- `faq`
- `allowWorkerSelection`：是否允许用户指定打手
- `recommendedWorkers`：推荐打手列表，结构同 `workers` 简要字段

## 2. 打手/护航

### 2.1 获取打手列表

`GET /api/workers`

请求参数：

- `status`：全部 / 可接单 / 可预约 / 忙碌
- `serviceType`：全部 / 护航 / 任务 / 保险箱 / 陪玩指导
- `platform`：全部 / 端游 / 手游
- `map`：全部 / 零号大坝 / 长弓溪谷 / 航天基地 / 其他
- `difficulty`：全部 / 普通 / 机密 / 绝密 / 教学
- `sort`：推荐 / 在线优先 / 评分最高 / 服务最多 / 价格升序 / 价格降序
- `keyword`：昵称、地图、能力标签搜索

返回：

```json
{
  "items": [
    {
      "id": "worker_1001",
      "codeName": "青锋",
      "level": "S级",
      "status": "可接单",
      "avatar": "/images/workers/qingfeng.png",
      "tags": ["突击", "控点", "撤离护送"],
      "platforms": ["端游"],
      "maps": ["航天基地", "巴克什"],
      "serviceTypes": ["护航", "保险箱"],
      "intro": "主突击位，擅长高价值区控点、撤离护送。",
      "hourPrice": 268,
      "rating": "4.9",
      "servedCount": 1280,
      "canBeSelected": true
    }
  ]
}
```

状态规则：

- `可接单` 且 `canBeSelected=true`：前台允许立即指定下单。
- `可预约`：前台允许预约，订单需客服或打手确认。
- `忙碌`：前台仅允许查看详情、收藏或联系客服。
- `休息` / `停用` / `黑名单`：默认不在前台列表展示。

### 2.2 获取打手详情

`GET /api/workers/{id}`

在列表字段基础上增加：

- `role`：服务定位
- `bio`：个人简介
- `capabilities`：能力标签
- `serviceRules`：服务规则
- `availableSlots`：可预约时间，P1
- `reviews`：评价摘要，P1
- `favorite`：当前用户是否已收藏
- `selectionNotice`：指定打手下单说明

### 2.3 收藏/取消收藏打手

`POST /api/workers/{id}/favorite`

`DELETE /api/workers/{id}/favorite`

返回：

```json
{
  "favorite": true
}
```

## 3. 筛选配置

`GET /api/product-filters`

返回：

- `categories`
- `platforms`
- `modes`
- `priceRanges`
- `sortOptions`
- `workerStatuses`
- `workerMaps`
- `workerDifficulties`

## 4. 订单

### 4.1 订单预览

`POST /api/orders/preview`

请求：

```json
{
  "productId": 32072,
  "selectedWorkerId": "worker_1001",
  "demand": "护航端游",
  "wechat": "先锋队员",
  "gameName": "DeltaRunner",
  "gameId": "43091827",
  "platform": "PC",
  "mode": "烽火地带",
  "serviceTime": "立即开始",
  "remark": "优先推进任务"
}
```

返回：

```json
{
  "productAmount": 288,
  "workerAmount": 0,
  "discountAmount": 0,
  "payAmount": 288,
  "selectedWorker": {
    "id": "worker_1001",
    "codeName": "青锋",
    "status": "可接单",
    "hourPrice": 268,
    "canBeSelected": true
  },
  "selectionValid": true,
  "selectionNotice": "支付后将优先由青锋接单，超时未接可改派或退款。"
}
```

说明：

- 未选择打手时，`selectedWorkerId` 可为空，订单走平台派单。
- 选择打手时，预览接口必须实时校验打手状态、能力范围和价格规则。
- 若打手不可接单，返回 `selectionValid=false` 和可展示原因，前台应阻止即时支付或引导预约/改选。

### 4.2 创建订单

`POST /api/orders`

请求字段同预览接口。

返回：

```json
{
  "id": "DS202605200001",
  "status": "待支付",
  "paymentStatus": "待支付",
  "dispatchType": "selected_worker",
  "selectedWorkerId": "worker_1001"
}
```

创建订单只落库为 `待支付`，不会模拟支付成功。

### 4.3 微信支付预下单

`POST /api/orders/{id}/payment`

说明：

- 需要微信登录后的用户 token。
- 后端调用微信支付 JSAPI 下单，返回可直接传给 `wx.requestPayment` 的参数。
- 若服务端未配置微信支付商户参数，接口返回 `503` 和明确配置缺失信息。

返回：

```json
{
  "orderId": "DS202605200001",
  "paymentId": "PAY1779200000000",
  "paymentParams": {
    "timeStamp": "1779200000",
    "nonceStr": "nonce",
    "package": "prepay_id=wx_prepray_id",
    "signType": "RSA",
    "paySign": "signature"
  }
}
```

支付状态流转：

- `wx.requestPayment` 成功后前台进入支付成功页。
- 服务端以微信支付回调为准，验签解密后将 `paymentStatus` 更新为 `已支付`。
- 支付成功后订单进入 `待派单` 或指定打手待接单流程。

指定打手订单建议：

- 支付成功后进入 `派单中`，并标记 `dispatchType=selected_worker`。
- 指定打手需在后台配置的超时时间内接单。
- 若打手拒单或超时，订单保留支付状态，支持客服改派、用户改选或退款。

### 4.4 获取订单列表

`GET /api/orders?status=全部`

订单状态：

- `待支付`
- `待派单`
- `派单中`
- `已接单`
- `服务中`
- `待确认`
- `已完成`
- `售后中`
- `已取消`

订单列表字段建议增加：

- `dispatchType`：`platform` / `selected_worker`
- `selectedWorker`：用户指定打手，未指定为空
- `worker`：实际服务人员，未接单为空或待分配
- `workerAcceptDeadline`：指定打手接单截止时间，适用于指定单

### 4.5 获取订单详情

`GET /api/orders/{id}`

返回字段：

- 订单基础信息：`id`、`productId`、`name`、`amount`、`status`、`time`、`paidAt`
- 派单类型：`dispatchType`
- 用户指定打手：`selectedWorker`
- 实际服务人员：`worker`
- 指定打手接单截止时间：`workerAcceptDeadline`
- 作战信息：`gameInfo`
- 服务日志：`logs`
- 商品快照：后端建议返回 `productSnapshot`；当前前台会优先使用订单字段，必要时再用 `productId` 关联已从接口拉取的商品信息。

### 4.6 订单操作

`POST /api/orders/{id}/actions`

请求：

```json
{
  "action": "confirm"
}
```

建议 action 枚举：

- `pay`
- `cancel`
- `confirm`
- `after_sale`
- `contact_service`
- `change_worker`
- `accept_platform_dispatch`

## 5. 客服上下文

客服入口建议携带：

- `scene`: `product` / `order` / `profile`
- `productId`
- `orderId`
- `workerId`
- `userId`

P0 可使用微信小程序客服能力；P1 再接工单系统。
