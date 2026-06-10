const fs = require('fs')
const path = require('path')
const { Pool } = require('pg')
const { seedData } = require('./seed')

const dataDir = path.join(__dirname, '..', 'data')
const dataFile = path.join(dataDir, 'db.json')
const databaseUrl = process.env.DATABASE_URL || ''
const isProduction = process.env.NODE_ENV === 'production'
const tableMap = {
  products: 'delta_products',
  workers: 'delta_workers',
  orders: 'delta_orders',
  payments: 'delta_payments',
  users: 'delta_users',
  adminUsers: 'delta_admin_users',
  operationLogs: 'delta_operation_logs'
}
const relationalTableMap = {
  products: 'delta_rel_products',
  workers: 'delta_rel_workers',
  orders: 'delta_rel_orders',
  payments: 'delta_rel_payments',
  users: 'delta_rel_users',
  adminUsers: 'delta_rel_admin_users',
  operationLogs: 'delta_rel_operation_logs'
}
let pool
let pgReady = false
let relationalReady

function ensureDataFile() {
  if (!fs.existsSync(dataDir)) fs.mkdirSync(dataDir, { recursive: true })
  if (!fs.existsSync(dataFile)) {
    fs.writeFileSync(dataFile, JSON.stringify(seedData, null, 2))
  }
}

function getPool() {
  if (!pool) {
    pool = new Pool({
      connectionString: databaseUrl,
      max: Number(process.env.DATABASE_POOL_SIZE || 10)
    })
  }
  return pool
}

function normalizeDb(db) {
  return {
    products: Array.isArray(db.products) ? db.products : [],
    workers: Array.isArray(db.workers) ? db.workers : [],
    orders: Array.isArray(db.orders) ? db.orders : [],
    payments: Array.isArray(db.payments) ? db.payments : [],
    users: Array.isArray(db.users) ? db.users : [],
    adminUsers: Array.isArray(db.adminUsers) ? db.adminUsers : [],
    operationLogs: Array.isArray(db.operationLogs) ? db.operationLogs : []
  }
}

async function ensurePgSchema() {
  if (pgReady) return
  const client = await getPool().connect()
  try {
    for (const table of Object.values(tableMap)) {
      await client.query(`
        CREATE TABLE IF NOT EXISTS ${table} (
          id TEXT PRIMARY KEY,
          data JSONB NOT NULL,
          updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        )
      `)
    }
    pgReady = true
  } finally {
    client.release()
  }
}

async function hasRelationalSchema(client) {
  if (typeof relationalReady === 'boolean') return relationalReady
  const result = await client.query(
    `SELECT COUNT(*)::int AS found
     FROM unnest($1::text[]) AS table_name
     WHERE to_regclass('public.' || table_name) IS NOT NULL`,
    [Object.values(relationalTableMap)]
  )
  relationalReady = result.rows[0].found === Object.keys(relationalTableMap).length
  return relationalReady
}

function asArray(value) {
  return Array.isArray(value) ? value : []
}

function asObject(value) {
  return value && typeof value === 'object' && !Array.isArray(value) ? value : {}
}

function numberValue(value, fallback = 0) {
  const parsed = Number(value)
  return Number.isFinite(parsed) ? parsed : fallback
}

function nullableNumber(value) {
  if (value === undefined || value === null || value === '') return null
  const parsed = Number(value)
  return Number.isFinite(parsed) ? parsed : null
}

function boolValue(value, fallback = false) {
  if (typeof value === 'boolean') return value
  if (value === 'true') return true
  if (value === 'false') return false
  return fallback
}

function jsonParam(value, fallback) {
  return JSON.stringify(value === undefined || value === null ? fallback : value)
}

function mergeRaw(row, values) {
  return { ...asObject(row.raw), ...values }
}

function textOrEmpty(value) {
  return value === undefined || value === null ? '' : String(value)
}

function numberOrString(value) {
  const numeric = Number(value)
  return Number.isInteger(numeric) && String(numeric) === String(value) ? numeric : value
}

async function readRows(client, table, orderBy) {
  const result = await client.query(`SELECT data FROM ${table} ${orderBy}`)
  return result.rows.map(row => row.data)
}

async function readRelationalDb(client) {
  const productsResult = await client.query('SELECT * FROM delta_rel_products ORDER BY id')
  const workersResult = await client.query('SELECT * FROM delta_rel_workers ORDER BY id')
  const usersResult = await client.query('SELECT * FROM delta_rel_users ORDER BY created_at DESC, id DESC')
  const adminUsersResult = await client.query('SELECT * FROM delta_rel_admin_users ORDER BY username')
  const ordersResult = await client.query('SELECT * FROM delta_rel_orders ORDER BY created_at DESC, id DESC')
  const paymentsResult = await client.query('SELECT * FROM delta_rel_payments ORDER BY created_at DESC, id DESC')
  const operationLogsResult = await client.query('SELECT * FROM delta_rel_operation_logs ORDER BY created_at DESC, id DESC')

  return normalizeDb({
    products: productsResult.rows.map(row => mergeRaw(row, {
      id: asObject(row.raw).id !== undefined ? asObject(row.raw).id : numberOrString(row.id),
      name: row.name,
      type: row.type,
      platform: row.platform,
      mode: row.mode,
      price: numberValue(row.price),
      status: row.status,
      sales: row.sales,
      image: row.image,
      serviceScope: row.service_scope,
      requirement: row.requirement,
      riskRule: row.risk_rule,
      refundRule: row.refund_rule,
      afterSaleRule: row.after_sale_rule,
      allowWorkerSelection: row.allow_worker_selection,
      tags: asArray(row.tags)
    })),
    workers: workersResult.rows.map(row => mergeRaw(row, {
      id: row.id,
      codeName: row.code_name,
      level: row.level,
      status: row.status,
      frontVisible: row.front_visible,
      canBeSelected: row.can_be_selected,
      gender: row.gender,
      role: row.role,
      intro: row.intro,
      bio: row.bio,
      platforms: asArray(row.platforms),
      maps: asArray(row.maps),
      tags: asArray(row.tags),
      serviceTypes: asArray(row.service_types),
      difficulties: asArray(row.difficulties),
      capabilities: asArray(row.capabilities),
      serviceRules: asArray(row.service_rules),
      availableSlots: asArray(row.available_slots),
      reviews: asArray(row.reviews),
      hourPrice: numberValue(row.hour_price),
      rating: row.rating === null ? '' : String(row.rating),
      servedCount: numberValue(row.served_count),
      settlementRate: row.settlement_rate === null ? undefined : numberValue(row.settlement_rate),
      internalRemark: row.internal_remark,
      avatar: row.avatar,
      voiceUrl: row.voice_url,
      voiceDuration: row.voice_duration,
      selectionNotice: row.selection_notice
    })),
    users: usersResult.rows.map(row => mergeRaw(row, {
      id: row.id,
      openid: row.openid,
      unionid: row.unionid,
      nickName: row.nick_name,
      avatarUrl: row.avatar_url,
      phoneNumber: row.phone_number,
      createdAt: row.created_at_text,
      updatedAt: row.updated_at_text
    })),
    adminUsers: adminUsersResult.rows.map(row => mergeRaw(row, {
      id: row.id,
      username: row.username,
      passwordHash: row.password_hash,
      role: row.role,
      enabled: row.enabled,
      createdAt: row.created_at_text,
      updatedAt: row.updated_at_text
    })),
    orders: ordersResult.rows.map(row => mergeRaw(row, {
      id: row.id,
      userId: row.user_id,
      productId: numberOrString(row.product_id),
      productName: row.product_name,
      amount: numberValue(row.amount),
      status: row.status,
      paymentStatus: row.payment_status,
      dispatchType: row.dispatch_type,
      selectedWorkerId: row.selected_worker_id || '',
      assignedWorkerId: row.assigned_worker_id || '',
      contact: asObject(row.contact),
      pricing: asObject(row.pricing),
      productSnapshot: asObject(row.product_snapshot),
      logs: asArray(row.logs),
      internalNotes: asArray(row.internal_notes),
      createdAt: row.created_at_text,
      paidAt: row.paid_at_text,
      updatedAt: row.updated_at_text
    })),
    payments: paymentsResult.rows.map(row => mergeRaw(row, {
      id: row.id,
      orderId: row.order_id,
      channel: row.channel,
      amount: numberValue(row.amount),
      status: row.status,
      transactionId: row.transaction_id || '',
      prepayPackage: row.prepay_package,
      refund: asObject(row.refund),
      createdAt: row.created_at_text,
      paidAt: row.paid_at_text,
      refundAt: row.refund_at_text,
      refundedAt: row.refunded_at_text,
      updatedAt: row.updated_at_text
    })),
    operationLogs: operationLogsResult.rows.map(row => mergeRaw(row, {
      id: row.id,
      actor: row.actor,
      action: row.action,
      targetType: row.target_type,
      targetId: row.target_id,
      detail: row.detail,
      createdAt: row.created_at_text
    }))
  })
}

async function readPgDb() {
  await ensurePgSchema()
  const client = await getPool().connect()
  try {
    const db = await hasRelationalSchema(client)
      ? await readRelationalDb(client)
      : normalizeDb({
          products: await readRows(client, tableMap.products, 'ORDER BY (data->>\'id\')::TEXT'),
          workers: await readRows(client, tableMap.workers, 'ORDER BY (data->>\'id\')::TEXT'),
          orders: await readRows(client, tableMap.orders, 'ORDER BY data->>\'createdAt\' DESC NULLS LAST, id DESC'),
          payments: await readRows(client, tableMap.payments, 'ORDER BY data->>\'createdAt\' DESC NULLS LAST, id DESC'),
          users: await readRows(client, tableMap.users, 'ORDER BY data->>\'createdAt\' DESC NULLS LAST, id DESC'),
          adminUsers: await readRows(client, tableMap.adminUsers, 'ORDER BY (data->>\'username\')::TEXT'),
          operationLogs: await readRows(client, tableMap.operationLogs, 'ORDER BY data->>\'createdAt\' DESC NULLS LAST, id DESC')
        })
    if (!isProduction && !db.products.length && !db.workers.length && !db.adminUsers.length) {
      await writePgDb(normalizeDb(seedData))
      return normalizeDb(seedData)
    }
    return db
  } finally {
    client.release()
  }
}

async function upsertCollection(client, table, items) {
  const ids = items.map(item => String(item.id))
  if (ids.length) {
    await client.query(`DELETE FROM ${table} WHERE NOT (id = ANY($1::text[]))`, [ids])
  } else {
    await client.query(`DELETE FROM ${table}`)
  }
  for (const item of items) {
    await client.query(
      `INSERT INTO ${table} (id, data, updated_at)
       VALUES ($1, $2::jsonb, NOW())
       ON CONFLICT (id)
       DO UPDATE SET data = EXCLUDED.data, updated_at = NOW()`,
      [String(item.id), JSON.stringify(item)]
    )
  }
}

async function deleteMissing(client, table, ids) {
  if (ids.length) {
    await client.query(`DELETE FROM ${table} WHERE NOT (id = ANY($1::text[]))`, [ids])
  } else {
    await client.query(`DELETE FROM ${table}`)
  }
}

async function writeRelationalProducts(client, products) {
  for (const item of products) {
    await client.query(
      `INSERT INTO delta_rel_products (
        id, name, type, platform, mode, price, status, sales, image, service_scope,
        requirement, risk_rule, refund_rule, after_sale_rule, allow_worker_selection, tags, raw, updated_at
      )
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16::jsonb,$17::jsonb,NOW())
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
        updated_at = NOW()`,
      [
        String(item.id),
        textOrEmpty(item.name) || '未命名商品',
        textOrEmpty(item.type) || '护航',
        textOrEmpty(item.platform) || '端游',
        textOrEmpty(item.mode),
        numberValue(item.price),
        ['上架', '下架'].includes(item.status) ? item.status : '下架',
        textOrEmpty(item.sales) || '0',
        textOrEmpty(item.image),
        textOrEmpty(item.serviceScope),
        textOrEmpty(item.requirement),
        textOrEmpty(item.riskRule),
        textOrEmpty(item.refundRule),
        textOrEmpty(item.afterSaleRule),
        boolValue(item.allowWorkerSelection, true),
        jsonParam(asArray(item.tags), []),
        jsonParam(item, {})
      ]
    )
  }
}

async function writeRelationalWorkers(client, workers) {
  const validStatuses = ['可接单', '可预约', '忙碌', '休息', '下线', '封禁', '停用', '黑名单']
  for (const item of workers) {
    await client.query(
      `INSERT INTO delta_rel_workers (
        id, code_name, level, status, front_visible, can_be_selected, gender, role, intro, bio,
        platforms, maps, tags, service_types, difficulties, capabilities, service_rules, available_slots,
        reviews, hour_price, rating, served_count, settlement_rate, internal_remark, avatar, voice_url,
        voice_duration, selection_notice, raw, updated_at
      )
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11::jsonb,$12::jsonb,$13::jsonb,$14::jsonb,$15::jsonb,
        $16::jsonb,$17::jsonb,$18::jsonb,$19::jsonb,$20,$21,$22,$23,$24,$25,$26,$27,$28,$29::jsonb,NOW())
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
        updated_at = NOW()`,
      [
        String(item.id),
        textOrEmpty(item.codeName) || '未命名护航',
        textOrEmpty(item.level),
        validStatuses.includes(item.status) ? item.status : '休息',
        boolValue(item.frontVisible, true),
        boolValue(item.canBeSelected, false),
        textOrEmpty(item.gender),
        textOrEmpty(item.role),
        textOrEmpty(item.intro),
        textOrEmpty(item.bio),
        jsonParam(asArray(item.platforms), []),
        jsonParam(asArray(item.maps), []),
        jsonParam(asArray(item.tags), []),
        jsonParam(asArray(item.serviceTypes), []),
        jsonParam(asArray(item.difficulties), []),
        jsonParam(asArray(item.capabilities), []),
        jsonParam(asArray(item.serviceRules), []),
        jsonParam(asArray(item.availableSlots), []),
        jsonParam(asArray(item.reviews), []),
        numberValue(item.hourPrice),
        nullableNumber(item.rating),
        Math.max(0, Math.trunc(numberValue(item.servedCount))),
        nullableNumber(item.settlementRate),
        textOrEmpty(item.internalRemark),
        textOrEmpty(item.avatar),
        textOrEmpty(item.voiceUrl),
        textOrEmpty(item.voiceDuration),
        textOrEmpty(item.selectionNotice),
        jsonParam(item, {})
      ]
    )
  }
}

async function writeRelationalUsers(client, users) {
  for (const item of users) {
    await client.query(
      `INSERT INTO delta_rel_users (
        id, openid, unionid, nick_name, avatar_url, phone_number, raw, created_at_text, updated_at_text, updated_at
      )
      VALUES ($1,$2,$3,$4,$5,$6,$7::jsonb,$8,$9,NOW())
      ON CONFLICT (id) DO UPDATE SET
        openid = EXCLUDED.openid,
        unionid = EXCLUDED.unionid,
        nick_name = EXCLUDED.nick_name,
        avatar_url = EXCLUDED.avatar_url,
        phone_number = EXCLUDED.phone_number,
        raw = EXCLUDED.raw,
        created_at_text = EXCLUDED.created_at_text,
        updated_at_text = EXCLUDED.updated_at_text,
        updated_at = NOW()`,
      [
        String(item.id),
        textOrEmpty(item.openid) || String(item.id),
        textOrEmpty(item.unionid),
        textOrEmpty(item.nickName),
        textOrEmpty(item.avatarUrl),
        textOrEmpty(item.phoneNumber),
        jsonParam(item, {}),
        textOrEmpty(item.createdAt),
        textOrEmpty(item.updatedAt)
      ]
    )
  }
}

async function writeRelationalAdminUsers(client, adminUsers) {
  const validRoles = ['超级管理员', '运营', '派单员', '客服', '财务']
  for (const item of adminUsers) {
    await client.query(
      `INSERT INTO delta_rel_admin_users (
        id, username, password_hash, role, enabled, raw, created_at_text, updated_at_text, updated_at
      )
      VALUES ($1,$2,$3,$4,$5,$6::jsonb,$7,$8,NOW())
      ON CONFLICT (id) DO UPDATE SET
        username = EXCLUDED.username,
        password_hash = EXCLUDED.password_hash,
        role = EXCLUDED.role,
        enabled = EXCLUDED.enabled,
        raw = EXCLUDED.raw,
        created_at_text = EXCLUDED.created_at_text,
        updated_at_text = EXCLUDED.updated_at_text,
        updated_at = NOW()`,
      [
        String(item.id),
        textOrEmpty(item.username),
        textOrEmpty(item.passwordHash),
        validRoles.includes(item.role) ? item.role : '运营',
        boolValue(item.enabled, true),
        jsonParam(item, {}),
        textOrEmpty(item.createdAt),
        textOrEmpty(item.updatedAt)
      ]
    )
  }
}

async function writeRelationalOrders(client, orders, workerIds) {
  const validStatuses = ['待支付', '待派单', '派单中', '已接单', '服务中', '待确认', '已完成', '售后中', '已取消']
  const validPaymentStatuses = ['待支付', '已支付', '退款中', '已退款', '失败', '已关闭']
  const validDispatchTypes = ['platform', 'selected_worker', 'reservation']
  for (const item of orders) {
    const selectedWorkerId = textOrEmpty(item.selectedWorkerId)
    const assignedWorkerId = textOrEmpty(item.assignedWorkerId)
    await client.query(
      `INSERT INTO delta_rel_orders (
        id, user_id, product_id, product_name, amount, status, payment_status, dispatch_type,
        selected_worker_id, assigned_worker_id, contact, pricing, product_snapshot, logs, internal_notes,
        raw, created_at_text, paid_at_text, updated_at_text, updated_at
      )
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11::jsonb,$12::jsonb,$13::jsonb,$14::jsonb,$15::jsonb,
        $16::jsonb,$17,$18,$19,NOW())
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
        updated_at = NOW()`,
      [
        String(item.id),
        String(item.userId),
        String(item.productId),
        textOrEmpty(item.productName) || '未命名订单',
        numberValue(item.amount),
        validStatuses.includes(item.status) ? item.status : '待支付',
        validPaymentStatuses.includes(item.paymentStatus) ? item.paymentStatus : '待支付',
        validDispatchTypes.includes(item.dispatchType) ? item.dispatchType : 'platform',
        selectedWorkerId && workerIds.has(selectedWorkerId) ? selectedWorkerId : null,
        assignedWorkerId && workerIds.has(assignedWorkerId) ? assignedWorkerId : null,
        jsonParam(asObject(item.contact), {}),
        jsonParam(asObject(item.pricing), {}),
        jsonParam(asObject(item.productSnapshot), {}),
        jsonParam(asArray(item.logs), []),
        jsonParam(asArray(item.internalNotes), []),
        jsonParam(item, {}),
        textOrEmpty(item.createdAt),
        textOrEmpty(item.paidAt),
        textOrEmpty(item.updatedAt)
      ]
    )
  }
}

async function writeRelationalPayments(client, payments) {
  const validStatuses = ['待支付', '已支付', '退款中', '已退款', '失败', '已关闭']
  for (const item of payments) {
    await client.query(
      `INSERT INTO delta_rel_payments (
        id, order_id, channel, amount, status, transaction_id, prepay_package, refund, raw,
        created_at_text, paid_at_text, refund_at_text, refunded_at_text, updated_at_text, updated_at
      )
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8::jsonb,$9::jsonb,$10,$11,$12,$13,$14,NOW())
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
        updated_at = NOW()`,
      [
        String(item.id),
        String(item.orderId),
        textOrEmpty(item.channel) || '微信支付',
        numberValue(item.amount),
        validStatuses.includes(item.status) ? item.status : '待支付',
        textOrEmpty(item.transactionId) || null,
        textOrEmpty(item.prepayPackage),
        jsonParam(asObject(item.refund), {}),
        jsonParam(item, {}),
        textOrEmpty(item.createdAt),
        textOrEmpty(item.paidAt),
        textOrEmpty(item.refundAt),
        textOrEmpty(item.refundedAt),
        textOrEmpty(item.updatedAt)
      ]
    )
  }
}

async function writeRelationalOperationLogs(client, logs) {
  for (const item of logs) {
    await client.query(
      `INSERT INTO delta_rel_operation_logs (
        id, actor, action, target_type, target_id, detail, raw, created_at_text, created_at
      )
      VALUES ($1,$2,$3,$4,$5,$6,$7::jsonb,$8,NOW())
      ON CONFLICT (id) DO UPDATE SET
        actor = EXCLUDED.actor,
        action = EXCLUDED.action,
        target_type = EXCLUDED.target_type,
        target_id = EXCLUDED.target_id,
        detail = EXCLUDED.detail,
        raw = EXCLUDED.raw,
        created_at_text = EXCLUDED.created_at_text`,
      [
        String(item.id),
        textOrEmpty(item.actor) || 'system',
        textOrEmpty(item.action) || 'unknown',
        textOrEmpty(item.targetType) || 'unknown',
        textOrEmpty(item.targetId),
        textOrEmpty(item.detail),
        jsonParam(item, {}),
        textOrEmpty(item.createdAt)
      ]
    )
  }
}

async function writeRelationalDb(client, db) {
  const productIds = db.products.map(item => String(item.id))
  const workerIds = new Set(db.workers.map(item => String(item.id)))
  const workerIdList = Array.from(workerIds)
  const userIds = db.users.map(item => String(item.id))
  const adminUserIds = db.adminUsers.map(item => String(item.id))
  const orderIds = db.orders.map(item => String(item.id))
  const paymentIds = db.payments.map(item => String(item.id))
  const logIds = db.operationLogs.map(item => String(item.id))

  await writeRelationalProducts(client, db.products)
  await writeRelationalWorkers(client, db.workers)
  await writeRelationalUsers(client, db.users)
  await writeRelationalAdminUsers(client, db.adminUsers)
  await writeRelationalOrders(client, db.orders, workerIds)
  await writeRelationalPayments(client, db.payments)
  await writeRelationalOperationLogs(client, db.operationLogs)

  await deleteMissing(client, relationalTableMap.payments, paymentIds)
  await deleteMissing(client, relationalTableMap.orders, orderIds)
  await deleteMissing(client, relationalTableMap.operationLogs, logIds)
  await deleteMissing(client, relationalTableMap.products, productIds)
  await deleteMissing(client, relationalTableMap.workers, workerIdList)
  await deleteMissing(client, relationalTableMap.users, userIds)
  await deleteMissing(client, relationalTableMap.adminUsers, adminUserIds)
}

async function writePgDb(db) {
  await ensurePgSchema()
  const normalized = normalizeDb(db)
  const client = await getPool().connect()
  try {
    await client.query('BEGIN')
    if (await hasRelationalSchema(client)) {
      await writeRelationalDb(client, normalized)
    } else {
      for (const [key, table] of Object.entries(tableMap)) {
        await upsertCollection(client, table, normalized[key])
      }
    }
    await client.query('COMMIT')
  } catch (error) {
    await client.query('ROLLBACK')
    throw error
  } finally {
    client.release()
  }
}

async function readDb() {
  if (isProduction && !databaseUrl) throw new Error('Production requires DATABASE_URL; JSON fallback is disabled')
  if (databaseUrl) return readPgDb()
  ensureDataFile()
  return normalizeDb(JSON.parse(fs.readFileSync(dataFile, 'utf8')))
}

async function writeDb(db) {
  if (isProduction && !databaseUrl) throw new Error('Production requires DATABASE_URL; JSON fallback is disabled')
  if (databaseUrl) return writePgDb(db)
  fs.writeFileSync(dataFile, JSON.stringify(normalizeDb(db), null, 2))
}

async function checkDb() {
  if (isProduction && !databaseUrl) {
    return { type: 'postgres', ok: false, message: 'DATABASE_URL is required in production' }
  }
  if (!databaseUrl) {
    ensureDataFile()
    return { type: 'json', ok: fs.existsSync(dataFile) }
  }
  const result = await getPool().query('SELECT 1 AS ok')
  return { type: 'postgres', ok: result.rows[0].ok === 1 }
}

function nowText() {
  const date = new Date()
  const pad = value => String(value).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`
}

function nextOrderId(db) {
  const stamp = new Date().toISOString().slice(0, 10).replace(/-/g, '')
  const count = db.orders.filter(order => order.id.includes(stamp)).length + 1
  return `DS${stamp}${String(count).padStart(4, '0')}`
}

function publicWorker(worker) {
  const canOrder = worker.status === '可接单' && worker.canBeSelected === true
  const canReserve = worker.status === '可预约'
  return {
    id: worker.id,
    codeName: worker.codeName,
    level: worker.level,
    status: worker.status,
    gender: worker.gender || '',
    role: worker.role || (Array.isArray(worker.tags) ? worker.tags.join(' / ') : ''),
    intro: worker.intro || '',
    bio: worker.bio || worker.intro || '',
    platforms: worker.platforms,
    maps: worker.maps,
    tags: worker.tags,
    serviceTypes: worker.serviceTypes,
    difficulties: worker.difficulties,
    capabilities: worker.capabilities || worker.tags || [],
    serviceRules: worker.serviceRules || [],
    availableSlots: worker.availableSlots || [],
    reviews: worker.reviews || [],
    hourPrice: worker.hourPrice !== undefined && worker.hourPrice !== null ? worker.hourPrice : worker.price,
    rating: worker.rating,
    servedCount: worker.servedCount,
    avatar: worker.avatar || '',
    voiceUrl: worker.voiceUrl || '',
    voiceDuration: worker.voiceDuration || '',
    selectionNotice: worker.selectionNotice || '支付后将优先由该护航接单，超时未接可改派或退款。',
    canBeSelected: canOrder,
    canOrder,
    canReserve
  }
}

function addOperationLog(db, actor, action, targetType, targetId, detail) {
  db.operationLogs.unshift({
    id: `LOG${Date.now()}${Math.random().toString(16).slice(2, 8).toUpperCase()}`,
    actor: actor || 'system',
    action,
    targetType,
    targetId,
    detail,
    createdAt: nowText()
  })
}

module.exports = {
  addOperationLog,
  nextOrderId,
  nowText,
  publicWorker,
  readDb,
  writeDb,
  checkDb
}
