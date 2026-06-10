CREATE TABLE IF NOT EXISTS delta_rel_products (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL CHECK (length(trim(name)) > 0),
  type TEXT NOT NULL CHECK (length(trim(type)) > 0),
  platform TEXT NOT NULL CHECK (length(trim(platform)) > 0),
  mode TEXT NOT NULL DEFAULT '',
  price NUMERIC(12,2) NOT NULL CHECK (price >= 0),
  status TEXT NOT NULL CHECK (status IN ('上架', '下架')),
  sales TEXT NOT NULL DEFAULT '0',
  image TEXT NOT NULL DEFAULT '',
  service_scope TEXT NOT NULL DEFAULT '',
  requirement TEXT NOT NULL DEFAULT '',
  risk_rule TEXT NOT NULL DEFAULT '',
  refund_rule TEXT NOT NULL DEFAULT '',
  after_sale_rule TEXT NOT NULL DEFAULT '',
  allow_worker_selection BOOLEAN NOT NULL DEFAULT TRUE,
  tags JSONB NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(tags) = 'array'),
  raw JSONB NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(raw) = 'object'),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS delta_rel_workers (
  id TEXT PRIMARY KEY,
  code_name TEXT NOT NULL CHECK (length(trim(code_name)) > 0),
  level TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL CHECK (status IN ('可接单', '可预约', '忙碌', '休息', '下线', '封禁', '停用', '黑名单')),
  front_visible BOOLEAN NOT NULL DEFAULT TRUE,
  can_be_selected BOOLEAN NOT NULL DEFAULT FALSE,
  gender TEXT NOT NULL DEFAULT '',
  role TEXT NOT NULL DEFAULT '',
  intro TEXT NOT NULL DEFAULT '',
  bio TEXT NOT NULL DEFAULT '',
  platforms JSONB NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(platforms) = 'array'),
  maps JSONB NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(maps) = 'array'),
  tags JSONB NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(tags) = 'array'),
  service_types JSONB NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(service_types) = 'array'),
  difficulties JSONB NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(difficulties) = 'array'),
  capabilities JSONB NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(capabilities) = 'array'),
  service_rules JSONB NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(service_rules) = 'array'),
  available_slots JSONB NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(available_slots) = 'array'),
  reviews JSONB NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(reviews) = 'array'),
  hour_price NUMERIC(12,2) NOT NULL DEFAULT 0 CHECK (hour_price >= 0),
  rating NUMERIC(3,1) CHECK (rating IS NULL OR (rating >= 0 AND rating <= 5)),
  served_count INTEGER NOT NULL DEFAULT 0 CHECK (served_count >= 0),
  settlement_rate NUMERIC(5,4) CHECK (settlement_rate IS NULL OR (settlement_rate >= 0 AND settlement_rate <= 1)),
  internal_remark TEXT NOT NULL DEFAULT '',
  avatar TEXT NOT NULL DEFAULT '',
  voice_url TEXT NOT NULL DEFAULT '',
  voice_duration TEXT NOT NULL DEFAULT '',
  selection_notice TEXT NOT NULL DEFAULT '',
  raw JSONB NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(raw) = 'object'),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS delta_rel_users (
  id TEXT PRIMARY KEY,
  openid TEXT NOT NULL UNIQUE CHECK (length(trim(openid)) > 0),
  unionid TEXT NOT NULL DEFAULT '',
  nick_name TEXT NOT NULL DEFAULT '',
  avatar_url TEXT NOT NULL DEFAULT '',
  phone_number TEXT NOT NULL DEFAULT '',
  raw JSONB NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(raw) = 'object'),
  created_at_text TEXT NOT NULL DEFAULT '',
  updated_at_text TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS delta_rel_admin_users (
  id TEXT PRIMARY KEY,
  username TEXT NOT NULL UNIQUE CHECK (length(trim(username)) > 0),
  password_hash TEXT NOT NULL CHECK (length(trim(password_hash)) > 0),
  role TEXT NOT NULL CHECK (role IN ('超级管理员', '运营', '派单员', '客服', '财务')),
  enabled BOOLEAN NOT NULL DEFAULT TRUE,
  raw JSONB NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(raw) = 'object'),
  created_at_text TEXT NOT NULL DEFAULT '',
  updated_at_text TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS delta_rel_orders (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES delta_rel_users(id) ON DELETE RESTRICT,
  product_id TEXT NOT NULL REFERENCES delta_rel_products(id) ON DELETE RESTRICT,
  product_name TEXT NOT NULL CHECK (length(trim(product_name)) > 0),
  amount NUMERIC(12,2) NOT NULL CHECK (amount >= 0),
  status TEXT NOT NULL CHECK (status IN ('待支付', '待派单', '派单中', '已接单', '服务中', '待确认', '已完成', '售后中', '已取消')),
  payment_status TEXT NOT NULL CHECK (payment_status IN ('待支付', '已支付', '退款中', '已退款', '失败', '已关闭')),
  dispatch_type TEXT NOT NULL CHECK (dispatch_type IN ('platform', 'selected_worker', 'reservation')),
  selected_worker_id TEXT REFERENCES delta_rel_workers(id) ON DELETE SET NULL,
  assigned_worker_id TEXT REFERENCES delta_rel_workers(id) ON DELETE SET NULL,
  contact JSONB NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(contact) = 'object'),
  pricing JSONB NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(pricing) = 'object'),
  product_snapshot JSONB NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(product_snapshot) = 'object'),
  logs JSONB NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(logs) = 'array'),
  internal_notes JSONB NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(internal_notes) = 'array'),
  raw JSONB NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(raw) = 'object'),
  created_at_text TEXT NOT NULL DEFAULT '',
  paid_at_text TEXT NOT NULL DEFAULT '',
  updated_at_text TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS delta_rel_payments (
  id TEXT PRIMARY KEY,
  order_id TEXT NOT NULL REFERENCES delta_rel_orders(id) ON DELETE CASCADE,
  channel TEXT NOT NULL CHECK (length(trim(channel)) > 0),
  amount NUMERIC(12,2) NOT NULL CHECK (amount >= 0),
  status TEXT NOT NULL CHECK (status IN ('待支付', '已支付', '退款中', '已退款', '失败', '已关闭')),
  transaction_id TEXT UNIQUE,
  prepay_package TEXT NOT NULL DEFAULT '',
  refund JSONB NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(refund) = 'object'),
  raw JSONB NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(raw) = 'object'),
  created_at_text TEXT NOT NULL DEFAULT '',
  paid_at_text TEXT NOT NULL DEFAULT '',
  refund_at_text TEXT NOT NULL DEFAULT '',
  refunded_at_text TEXT NOT NULL DEFAULT '',
  updated_at_text TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS delta_rel_operation_logs (
  id TEXT PRIMARY KEY,
  actor TEXT NOT NULL DEFAULT 'system',
  action TEXT NOT NULL CHECK (length(trim(action)) > 0),
  target_type TEXT NOT NULL CHECK (length(trim(target_type)) > 0),
  target_id TEXT NOT NULL DEFAULT '',
  detail TEXT NOT NULL DEFAULT '',
  raw JSONB NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(raw) = 'object'),
  created_at_text TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS delta_rel_products_status_idx ON delta_rel_products (status);
CREATE INDEX IF NOT EXISTS delta_rel_products_type_platform_idx ON delta_rel_products (type, platform);
CREATE INDEX IF NOT EXISTS delta_rel_workers_status_idx ON delta_rel_workers (status);
CREATE INDEX IF NOT EXISTS delta_rel_workers_visible_selectable_idx ON delta_rel_workers (front_visible, can_be_selected);
CREATE INDEX IF NOT EXISTS delta_rel_orders_user_status_idx ON delta_rel_orders (user_id, status);
CREATE INDEX IF NOT EXISTS delta_rel_orders_payment_status_idx ON delta_rel_orders (payment_status);
CREATE INDEX IF NOT EXISTS delta_rel_orders_product_idx ON delta_rel_orders (product_id);
CREATE INDEX IF NOT EXISTS delta_rel_orders_created_at_idx ON delta_rel_orders (created_at DESC);
CREATE INDEX IF NOT EXISTS delta_rel_payments_order_idx ON delta_rel_payments (order_id);
CREATE INDEX IF NOT EXISTS delta_rel_payments_status_idx ON delta_rel_payments (status);
CREATE UNIQUE INDEX IF NOT EXISTS delta_rel_payments_refund_no_uidx
  ON delta_rel_payments ((refund->>'outRefundNo'))
  WHERE COALESCE(refund->>'outRefundNo', '') <> '';
CREATE INDEX IF NOT EXISTS delta_rel_operation_logs_created_at_idx ON delta_rel_operation_logs (created_at DESC);
CREATE INDEX IF NOT EXISTS delta_rel_operation_logs_target_idx ON delta_rel_operation_logs (target_type, target_id);

INSERT INTO delta_rel_products (
  id, name, type, platform, mode, price, status, sales, image, service_scope, requirement,
  risk_rule, refund_rule, after_sale_rule, allow_worker_selection, tags, raw, updated_at
)
SELECT
  data->>'id',
  COALESCE(NULLIF(data->>'name', ''), '未命名商品'),
  COALESCE(NULLIF(data->>'type', ''), '护航'),
  COALESCE(NULLIF(data->>'platform', ''), '端游'),
  COALESCE(data->>'mode', ''),
  CASE WHEN COALESCE(data->>'price', '') ~ '^[0-9]+(\\.[0-9]+)?$' THEN (data->>'price')::numeric ELSE 0 END,
  CASE WHEN data->>'status' IN ('上架', '下架') THEN data->>'status' ELSE '下架' END,
  COALESCE(data->>'sales', '0'),
  COALESCE(data->>'image', ''),
  COALESCE(data->>'serviceScope', ''),
  COALESCE(data->>'requirement', ''),
  COALESCE(data->>'riskRule', ''),
  COALESCE(data->>'refundRule', ''),
  COALESCE(data->>'afterSaleRule', ''),
  CASE WHEN data->>'allowWorkerSelection' IN ('true', 'false') THEN (data->>'allowWorkerSelection')::boolean ELSE TRUE END,
  CASE WHEN jsonb_typeof(data->'tags') = 'array' THEN data->'tags' ELSE '[]'::jsonb END,
  data,
  NOW()
FROM delta_products
WHERE COALESCE(data->>'id', '') <> ''
ON CONFLICT (id) DO UPDATE SET
  name = EXCLUDED.name,
  type = EXCLUDED.type,
  platform = EXCLUDED.platform,
  mode = EXCLUDED.mode,
  price = EXCLUDED.price,
  status = EXCLUDED.status,
  sales = EXCLUDED.sales,
  image = EXCLUDED.image,
  service_scope = EXCLUDED.service_scope,
  requirement = EXCLUDED.requirement,
  risk_rule = EXCLUDED.risk_rule,
  refund_rule = EXCLUDED.refund_rule,
  after_sale_rule = EXCLUDED.after_sale_rule,
  allow_worker_selection = EXCLUDED.allow_worker_selection,
  tags = EXCLUDED.tags,
  raw = EXCLUDED.raw,
  updated_at = NOW();

INSERT INTO delta_rel_workers (
  id, code_name, level, status, front_visible, can_be_selected, gender, role, intro, bio,
  platforms, maps, tags, service_types, difficulties, capabilities, service_rules,
  available_slots, reviews, hour_price, rating, served_count, settlement_rate,
  internal_remark, avatar, voice_url, voice_duration, selection_notice, raw, updated_at
)
SELECT
  data->>'id',
  COALESCE(NULLIF(data->>'codeName', ''), '未命名护航'),
  COALESCE(data->>'level', ''),
  CASE WHEN data->>'status' IN ('可接单', '可预约', '忙碌', '休息', '下线', '封禁', '停用', '黑名单') THEN data->>'status' ELSE '休息' END,
  CASE WHEN data->>'frontVisible' IN ('true', 'false') THEN (data->>'frontVisible')::boolean ELSE TRUE END,
  CASE WHEN data->>'canBeSelected' IN ('true', 'false') THEN (data->>'canBeSelected')::boolean ELSE FALSE END,
  COALESCE(data->>'gender', ''),
  COALESCE(data->>'role', ''),
  COALESCE(data->>'intro', ''),
  COALESCE(data->>'bio', ''),
  CASE WHEN jsonb_typeof(data->'platforms') = 'array' THEN data->'platforms' ELSE '[]'::jsonb END,
  CASE WHEN jsonb_typeof(data->'maps') = 'array' THEN data->'maps' ELSE '[]'::jsonb END,
  CASE WHEN jsonb_typeof(data->'tags') = 'array' THEN data->'tags' ELSE '[]'::jsonb END,
  CASE WHEN jsonb_typeof(data->'serviceTypes') = 'array' THEN data->'serviceTypes' ELSE '[]'::jsonb END,
  CASE WHEN jsonb_typeof(data->'difficulties') = 'array' THEN data->'difficulties' ELSE '[]'::jsonb END,
  CASE WHEN jsonb_typeof(data->'capabilities') = 'array' THEN data->'capabilities' ELSE '[]'::jsonb END,
  CASE WHEN jsonb_typeof(data->'serviceRules') = 'array' THEN data->'serviceRules' ELSE '[]'::jsonb END,
  CASE WHEN jsonb_typeof(data->'availableSlots') = 'array' THEN data->'availableSlots' ELSE '[]'::jsonb END,
  CASE WHEN jsonb_typeof(data->'reviews') = 'array' THEN data->'reviews' ELSE '[]'::jsonb END,
  CASE WHEN COALESCE(data->>'hourPrice', '') ~ '^[0-9]+(\\.[0-9]+)?$' THEN (data->>'hourPrice')::numeric ELSE 0 END,
  CASE WHEN COALESCE(data->>'rating', '') ~ '^[0-9]+(\\.[0-9]+)?$' THEN (data->>'rating')::numeric ELSE NULL END,
  CASE WHEN COALESCE(data->>'servedCount', '') ~ '^[0-9]+$' THEN (data->>'servedCount')::integer ELSE 0 END,
  CASE WHEN COALESCE(data->>'settlementRate', '') ~ '^[0-9]+(\\.[0-9]+)?$' THEN (data->>'settlementRate')::numeric ELSE NULL END,
  COALESCE(data->>'internalRemark', ''),
  COALESCE(data->>'avatar', ''),
  COALESCE(data->>'voiceUrl', ''),
  COALESCE(data->>'voiceDuration', ''),
  COALESCE(data->>'selectionNotice', ''),
  data,
  NOW()
FROM delta_workers
WHERE COALESCE(data->>'id', '') <> ''
ON CONFLICT (id) DO UPDATE SET
  code_name = EXCLUDED.code_name,
  level = EXCLUDED.level,
  status = EXCLUDED.status,
  front_visible = EXCLUDED.front_visible,
  can_be_selected = EXCLUDED.can_be_selected,
  gender = EXCLUDED.gender,
  role = EXCLUDED.role,
  intro = EXCLUDED.intro,
  bio = EXCLUDED.bio,
  platforms = EXCLUDED.platforms,
  maps = EXCLUDED.maps,
  tags = EXCLUDED.tags,
  service_types = EXCLUDED.service_types,
  difficulties = EXCLUDED.difficulties,
  capabilities = EXCLUDED.capabilities,
  service_rules = EXCLUDED.service_rules,
  available_slots = EXCLUDED.available_slots,
  reviews = EXCLUDED.reviews,
  hour_price = EXCLUDED.hour_price,
  rating = EXCLUDED.rating,
  served_count = EXCLUDED.served_count,
  settlement_rate = EXCLUDED.settlement_rate,
  internal_remark = EXCLUDED.internal_remark,
  avatar = EXCLUDED.avatar,
  voice_url = EXCLUDED.voice_url,
  voice_duration = EXCLUDED.voice_duration,
  selection_notice = EXCLUDED.selection_notice,
  raw = EXCLUDED.raw,
  updated_at = NOW();

INSERT INTO delta_rel_users (
  id, openid, unionid, nick_name, avatar_url, phone_number, raw, created_at_text, updated_at_text, updated_at
)
SELECT
  data->>'id',
  data->>'openid',
  COALESCE(data->>'unionid', ''),
  COALESCE(data->>'nickName', ''),
  COALESCE(data->>'avatarUrl', ''),
  COALESCE(data->>'phoneNumber', ''),
  data,
  COALESCE(data->>'createdAt', ''),
  COALESCE(data->>'updatedAt', ''),
  NOW()
FROM delta_users
WHERE COALESCE(data->>'id', '') <> '' AND COALESCE(data->>'openid', '') <> ''
ON CONFLICT (id) DO UPDATE SET
  openid = EXCLUDED.openid,
  unionid = EXCLUDED.unionid,
  nick_name = EXCLUDED.nick_name,
  avatar_url = EXCLUDED.avatar_url,
  phone_number = EXCLUDED.phone_number,
  raw = EXCLUDED.raw,
  created_at_text = EXCLUDED.created_at_text,
  updated_at_text = EXCLUDED.updated_at_text,
  updated_at = NOW();

INSERT INTO delta_rel_admin_users (
  id, username, password_hash, role, enabled, raw, created_at_text, updated_at_text, updated_at
)
SELECT
  data->>'id',
  data->>'username',
  data->>'passwordHash',
  CASE WHEN data->>'role' IN ('超级管理员', '运营', '派单员', '客服', '财务') THEN data->>'role' ELSE '运营' END,
  CASE WHEN data->>'enabled' IN ('true', 'false') THEN (data->>'enabled')::boolean ELSE TRUE END,
  data,
  COALESCE(data->>'createdAt', ''),
  COALESCE(data->>'updatedAt', ''),
  NOW()
FROM delta_admin_users
WHERE COALESCE(data->>'id', '') <> '' AND COALESCE(data->>'username', '') <> '' AND COALESCE(data->>'passwordHash', '') <> ''
ON CONFLICT (id) DO UPDATE SET
  username = EXCLUDED.username,
  password_hash = EXCLUDED.password_hash,
  role = EXCLUDED.role,
  enabled = EXCLUDED.enabled,
  raw = EXCLUDED.raw,
  created_at_text = EXCLUDED.created_at_text,
  updated_at_text = EXCLUDED.updated_at_text,
  updated_at = NOW();

INSERT INTO delta_rel_orders (
  id, user_id, product_id, product_name, amount, status, payment_status, dispatch_type,
  selected_worker_id, assigned_worker_id, contact, pricing, product_snapshot, logs, internal_notes,
  raw, created_at_text, paid_at_text, updated_at_text, updated_at
)
SELECT
  data->>'id',
  data->>'userId',
  data->>'productId',
  COALESCE(NULLIF(data->>'productName', ''), '未命名订单'),
  CASE WHEN COALESCE(data->>'amount', '') ~ '^[0-9]+(\\.[0-9]+)?$' THEN (data->>'amount')::numeric ELSE 0 END,
  CASE WHEN data->>'status' IN ('待支付', '待派单', '派单中', '已接单', '服务中', '待确认', '已完成', '售后中', '已取消') THEN data->>'status' ELSE '待支付' END,
  CASE WHEN data->>'paymentStatus' IN ('待支付', '已支付', '退款中', '已退款', '失败', '已关闭') THEN data->>'paymentStatus' ELSE '待支付' END,
  CASE WHEN data->>'dispatchType' IN ('platform', 'selected_worker', 'reservation') THEN data->>'dispatchType' ELSE 'platform' END,
  CASE WHEN EXISTS (SELECT 1 FROM delta_rel_workers WHERE id = data->>'selectedWorkerId') THEN data->>'selectedWorkerId' ELSE NULL END,
  CASE WHEN EXISTS (SELECT 1 FROM delta_rel_workers WHERE id = data->>'assignedWorkerId') THEN data->>'assignedWorkerId' ELSE NULL END,
  CASE WHEN jsonb_typeof(data->'contact') = 'object' THEN data->'contact' ELSE '{}'::jsonb END,
  CASE WHEN jsonb_typeof(data->'pricing') = 'object' THEN data->'pricing' ELSE '{}'::jsonb END,
  CASE WHEN jsonb_typeof(data->'productSnapshot') = 'object' THEN data->'productSnapshot' ELSE '{}'::jsonb END,
  CASE WHEN jsonb_typeof(data->'logs') = 'array' THEN data->'logs' ELSE '[]'::jsonb END,
  CASE WHEN jsonb_typeof(data->'internalNotes') = 'array' THEN data->'internalNotes' ELSE '[]'::jsonb END,
  data,
  COALESCE(data->>'createdAt', ''),
  COALESCE(data->>'paidAt', ''),
  COALESCE(data->>'updatedAt', ''),
  NOW()
FROM delta_orders
WHERE COALESCE(data->>'id', '') <> ''
  AND EXISTS (SELECT 1 FROM delta_rel_users WHERE id = data->>'userId')
  AND EXISTS (SELECT 1 FROM delta_rel_products WHERE id = data->>'productId')
ON CONFLICT (id) DO UPDATE SET
  user_id = EXCLUDED.user_id,
  product_id = EXCLUDED.product_id,
  product_name = EXCLUDED.product_name,
  amount = EXCLUDED.amount,
  status = EXCLUDED.status,
  payment_status = EXCLUDED.payment_status,
  dispatch_type = EXCLUDED.dispatch_type,
  selected_worker_id = EXCLUDED.selected_worker_id,
  assigned_worker_id = EXCLUDED.assigned_worker_id,
  contact = EXCLUDED.contact,
  pricing = EXCLUDED.pricing,
  product_snapshot = EXCLUDED.product_snapshot,
  logs = EXCLUDED.logs,
  internal_notes = EXCLUDED.internal_notes,
  raw = EXCLUDED.raw,
  created_at_text = EXCLUDED.created_at_text,
  paid_at_text = EXCLUDED.paid_at_text,
  updated_at_text = EXCLUDED.updated_at_text,
  updated_at = NOW();

INSERT INTO delta_rel_payments (
  id, order_id, channel, amount, status, transaction_id, prepay_package, refund, raw,
  created_at_text, paid_at_text, refund_at_text, refunded_at_text, updated_at_text, updated_at
)
SELECT
  data->>'id',
  data->>'orderId',
  COALESCE(NULLIF(data->>'channel', ''), '微信支付'),
  CASE WHEN COALESCE(data->>'amount', '') ~ '^[0-9]+(\\.[0-9]+)?$' THEN (data->>'amount')::numeric ELSE 0 END,
  CASE WHEN data->>'status' IN ('待支付', '已支付', '退款中', '已退款', '失败', '已关闭') THEN data->>'status' ELSE '待支付' END,
  NULLIF(data->>'transactionId', ''),
  COALESCE(data->>'prepayPackage', ''),
  CASE WHEN jsonb_typeof(data->'refund') = 'object' THEN data->'refund' ELSE '{}'::jsonb END,
  data,
  COALESCE(data->>'createdAt', ''),
  COALESCE(data->>'paidAt', ''),
  COALESCE(data->>'refundAt', ''),
  COALESCE(data->>'refundedAt', ''),
  COALESCE(data->>'updatedAt', ''),
  NOW()
FROM delta_payments
WHERE COALESCE(data->>'id', '') <> ''
  AND EXISTS (SELECT 1 FROM delta_rel_orders WHERE id = data->>'orderId')
ON CONFLICT (id) DO UPDATE SET
  order_id = EXCLUDED.order_id,
  channel = EXCLUDED.channel,
  amount = EXCLUDED.amount,
  status = EXCLUDED.status,
  transaction_id = EXCLUDED.transaction_id,
  prepay_package = EXCLUDED.prepay_package,
  refund = EXCLUDED.refund,
  raw = EXCLUDED.raw,
  created_at_text = EXCLUDED.created_at_text,
  paid_at_text = EXCLUDED.paid_at_text,
  refund_at_text = EXCLUDED.refund_at_text,
  refunded_at_text = EXCLUDED.refunded_at_text,
  updated_at_text = EXCLUDED.updated_at_text,
  updated_at = NOW();

INSERT INTO delta_rel_operation_logs (
  id, actor, action, target_type, target_id, detail, raw, created_at_text, created_at
)
SELECT
  data->>'id',
  COALESCE(NULLIF(data->>'actor', ''), 'system'),
  COALESCE(NULLIF(data->>'action', ''), 'unknown'),
  COALESCE(NULLIF(data->>'targetType', ''), 'unknown'),
  COALESCE(data->>'targetId', ''),
  COALESCE(data->>'detail', ''),
  data,
  COALESCE(data->>'createdAt', ''),
  NOW()
FROM delta_operation_logs
WHERE COALESCE(data->>'id', '') <> ''
ON CONFLICT (id) DO UPDATE SET
  actor = EXCLUDED.actor,
  action = EXCLUDED.action,
  target_type = EXCLUDED.target_type,
  target_id = EXCLUDED.target_id,
  detail = EXCLUDED.detail,
  raw = EXCLUDED.raw,
  created_at_text = EXCLUDED.created_at_text;
