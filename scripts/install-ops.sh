#!/usr/bin/env bash
set -euo pipefail

APP_DIR="${DELTA_APP_DIR:-/opt/delta-service-miniapp/current}"
SERVICE_USER="${DELTA_SERVICE_USER:-root}"
BACKUP_TIME="${DELTA_BACKUP_TIME:-03:20}"
HEALTH_INTERVAL="${DELTA_HEALTH_INTERVAL:-5min}"

chmod +x "${APP_DIR}/scripts/backup-data.sh" "${APP_DIR}/scripts/monitor-health.sh"

cat >/etc/systemd/system/delta-service-backup.service <<UNIT
[Unit]
Description=Delta Service PostgreSQL backup
After=network.target

[Service]
Type=oneshot
User=${SERVICE_USER}
WorkingDirectory=${APP_DIR}
ExecStart=${APP_DIR}/scripts/backup-data.sh
UNIT

cat >/etc/systemd/system/delta-service-backup.timer <<UNIT
[Unit]
Description=Run Delta Service backup daily

[Timer]
OnCalendar=*-*-* ${BACKUP_TIME}:00
Persistent=true
RandomizedDelaySec=300

[Install]
WantedBy=timers.target
UNIT

cat >/etc/systemd/system/delta-service-health.service <<UNIT
[Unit]
Description=Delta Service health monitor
After=network.target

[Service]
Type=oneshot
User=${SERVICE_USER}
WorkingDirectory=${APP_DIR}
ExecStart=${APP_DIR}/scripts/monitor-health.sh
UNIT

cat >/etc/systemd/system/delta-service-health.timer <<UNIT
[Unit]
Description=Run Delta Service health monitor

[Timer]
OnBootSec=2min
OnUnitActiveSec=${HEALTH_INTERVAL}
AccuracySec=30s

[Install]
WantedBy=timers.target
UNIT

systemctl daemon-reload
systemctl enable --now delta-service-backup.timer delta-service-health.timer
systemctl list-timers 'delta-service-*' --no-pager
