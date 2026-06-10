CREATE TABLE IF NOT EXISTS delta_schema_migrations (
  version TEXT PRIMARY KEY,
  applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS delta_products (
  id TEXT PRIMARY KEY,
  data JSONB NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS delta_workers (
  id TEXT PRIMARY KEY,
  data JSONB NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS delta_orders (
  id TEXT PRIMARY KEY,
  data JSONB NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS delta_payments (
  id TEXT PRIMARY KEY,
  data JSONB NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS delta_users (
  id TEXT PRIMARY KEY,
  data JSONB NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS delta_admin_users (
  id TEXT PRIMARY KEY,
  data JSONB NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS delta_operation_logs (
  id TEXT PRIMARY KEY,
  data JSONB NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS delta_admin_users_username_uidx
  ON delta_admin_users ((data->>'username'));

CREATE UNIQUE INDEX IF NOT EXISTS delta_users_openid_uidx
  ON delta_users ((data->>'openid'));

CREATE UNIQUE INDEX IF NOT EXISTS delta_orders_id_uidx
  ON delta_orders ((data->>'id'));

CREATE UNIQUE INDEX IF NOT EXISTS delta_payments_id_uidx
  ON delta_payments ((data->>'id'));

CREATE UNIQUE INDEX IF NOT EXISTS delta_payments_transaction_uidx
  ON delta_payments ((data->>'transactionId'))
  WHERE COALESCE(data->>'transactionId', '') <> '';

CREATE UNIQUE INDEX IF NOT EXISTS delta_payments_refund_no_uidx
  ON delta_payments ((data->'refund'->>'outRefundNo'))
  WHERE COALESCE(data->'refund'->>'outRefundNo', '') <> '';

CREATE INDEX IF NOT EXISTS delta_products_status_idx
  ON delta_products ((data->>'status'));

CREATE INDEX IF NOT EXISTS delta_products_type_platform_idx
  ON delta_products ((data->>'type'), (data->>'platform'));

CREATE INDEX IF NOT EXISTS delta_workers_status_idx
  ON delta_workers ((data->>'status'));

CREATE INDEX IF NOT EXISTS delta_workers_selectable_idx
  ON delta_workers ((data->>'canBeSelected'));

CREATE INDEX IF NOT EXISTS delta_orders_user_status_idx
  ON delta_orders ((data->>'userId'), (data->>'status'));

CREATE INDEX IF NOT EXISTS delta_orders_payment_status_idx
  ON delta_orders ((data->>'paymentStatus'));

CREATE INDEX IF NOT EXISTS delta_orders_created_at_idx
  ON delta_orders ((data->>'createdAt') DESC);

CREATE INDEX IF NOT EXISTS delta_orders_product_idx
  ON delta_orders ((data->>'productId'));

CREATE INDEX IF NOT EXISTS delta_payments_order_idx
  ON delta_payments ((data->>'orderId'));

CREATE INDEX IF NOT EXISTS delta_payments_status_idx
  ON delta_payments ((data->>'status'));

CREATE INDEX IF NOT EXISTS delta_operation_logs_created_at_idx
  ON delta_operation_logs ((data->>'createdAt') DESC);

CREATE INDEX IF NOT EXISTS delta_operation_logs_target_idx
  ON delta_operation_logs ((data->>'targetType'), (data->>'targetId'));
