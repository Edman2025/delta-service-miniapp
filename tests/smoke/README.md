# 跨服务冒烟测试

验证**用户 → 下单 → 支付 → 后台派单 → 完成 → 退款**的完整业务链路。

## 启动

```bash
# 1. 启动服务
cd ../server && npm run dev:server &

# 2. 运行冒烟测试
cd ../tests
SMOKE_BASE_URL=http://127.0.0.1:8787 \
ADMIN_USERNAME=smoke_admin \
ADMIN_PASSWORD=smoke_admin_password \
npm run test:smoke
```

或者一次性：

```bash
ADMIN_USERNAME=admin \
ADMIN_PASSWORD=admin1234567890 \
SMOKE_BASE_URL=http://127.0.0.1:8787 \
node smoke/cross-service-smoke.js
```

## 步骤清单（21 步）

| ID | 名称 | 验证点 |
|---|---|---|
| S01 | 健康检查 | /api/health 返回 200 |
| S02 | 服务版本字段 | time 字段格式正确 |
| S03 | 后台登录 | 账号密码登录获取 adminToken |
| S04 | adminToken 可用 | /api/admin/me 通过鉴权 |
| S05 | 公开 API：商品 | GET /api/products |
| S06 | 公开 API：打手 | GET /api/workers |
| S07 | 用户 token 签发 | mock 用户 token |
| S08 | 用户下单 | POST /api/orders 创建订单 |
| S09 | 后台查询订单 | GET /api/admin/orders/:id |
| S10 | 后台派单 | POST /api/admin/orders/:id/assign |
| S11 | 后台加备注 | POST /api/admin/orders/:id/notes |
| S12 | 状态机流转 | 派单中 → 已接单 → 服务中 |
| S13 | 模拟支付 | 写入 payment 记录 |
| S14 | 推进到待确认 | 状态机 |
| S15 | 推进到已完成 | 状态机 |
| S16 | 后台发起退款 | 需配置微信支付 |
| S17 | 数据看板 | GET /api/admin/summary |
| S18 | 操作日志 | GET /api/admin/logs |
| S19 | 派单日志可查 | 验证日志完整性 |
| S20 | RBAC 隔离 | 派单员不能退款 |
| S21 | 限流保护 | 100 次连发不挂 |

## 退出码

| 退出码 | 含义 |
|---|---|
| 0 | 全部通过 |
| 1 | 至少 1 步失败 |
| 2 | 脚本异常崩溃 |

## CI 集成

```yaml
- name: 冒烟测试
  run: |
    cd server && npm start &
    sleep 5
    cd ../tests && npm run test:smoke
```
