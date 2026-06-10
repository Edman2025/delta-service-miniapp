# 运维监控、告警与备份

## 后台监控

- 后台入口：`系统监控`
- 接口：`GET /api/admin/monitoring`
- 权限：`dashboard:read`

监控内容：

- 数据库健康状态。
- 24 小时微信支付/退款回调失败次数。
- 待支付超过 30 分钟订单数。
- 已支付待派单超过 30 分钟订单数。
- 最近备份文件、大小、SHA256、备份时间。
- Node 进程运行时长、内存、PID。

## 支付回调失败告警

支付回调和退款回调失败时，服务端会：

- 写入操作日志：
  - `payment_notify_failed`
  - `refund_notify_failed`
- 在后台 `操作日志` 和 `系统监控` 中展示。
- 如果配置了 `ALERT_WEBHOOK_URL`，会向该地址发送 JSON 告警。

Webhook JSON 示例：

```json
{
  "title": "微信支付回调失败",
  "detail": "失败原因",
  "service": "delta-service-miniapp",
  "env": "production",
  "time": "2026-06-10 11:00:00",
  "action": "payment_notify_failed",
  "targetType": "wechat_pay_notify"
}
```

## 备份策略

脚本：`scripts/backup-data.sh`

生产环境使用 `DATABASE_URL` 时执行 PostgreSQL 备份：

- 格式：`pg_dump --format=custom`
- 目录：`/opt/delta-service-miniapp/backups`
- 保留：默认 14 天
- 最近备份元数据：`/opt/delta-service-miniapp/backups/latest.json`

`latest.json` 包含：

- 文件路径。
- 文件大小。
- SHA256。
- 备份时间。
- 保留天数。

## 定时任务

安装脚本：

```bash
/opt/delta-service-miniapp/current/scripts/install-ops.sh
```

已安装的 systemd timer：

- `delta-service-backup.timer`：每天凌晨执行备份。
- `delta-service-health.timer`：每 5 分钟执行健康检查。

常用命令：

```bash
systemctl list-timers 'delta-service-*'
systemctl start delta-service-backup.service
systemctl start delta-service-health.service
systemctl status delta-service-backup.service --no-pager -l
systemctl status delta-service-health.service --no-pager -l
journalctl -u delta-service-backup.service -n 100 --no-pager
journalctl -u delta-service-health.service -n 100 --no-pager
```

## 恢复备份

先确认备份文件：

```bash
cat /opt/delta-service-miniapp/backups/latest.json
```

恢复到 PostgreSQL 前建议先新建临时库验证：

```bash
createdb delta_service_restore_test
pg_restore --dbname=delta_service_restore_test /opt/delta-service-miniapp/backups/postgres-YYYYMMDD-HHMMSS.dump
```

确认无误后再执行生产恢复。生产恢复需要停服务、备份当前库，再 `pg_restore --clean`。

## 环境变量

建议配置在 systemd drop-in 或 `/opt/delta-service-miniapp/current/.env.backup`：

```bash
ALERT_WEBHOOK_URL=
DELTA_BACKUP_DIR=/opt/delta-service-miniapp/backups
DELTA_BACKUP_KEEP_DAYS=14
DELTA_HEALTH_URL=https://api-hepai.xunlian.co/delta-api/api/health
```
