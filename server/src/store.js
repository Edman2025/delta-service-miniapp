const fs = require('fs')
const path = require('path')
const { Pool } = require('pg')
const { seedData } = require('./seed')

const dataDir = path.join(__dirname, '..', 'data')
const dataFile = path.join(dataDir, 'db.json')
const databaseUrl = process.env.DATABASE_URL || ''
const tableMap = {
  products: 'delta_products',
  workers: 'delta_workers',
  orders: 'delta_orders',
  payments: 'delta_payments',
  users: 'delta_users',
  adminUsers: 'delta_admin_users',
  operationLogs: 'delta_operation_logs'
}
let pool
let pgReady = false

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

async function readRows(client, table, orderBy) {
  const result = await client.query(`SELECT data FROM ${table} ${orderBy}`)
  return result.rows.map(row => row.data)
}

async function readPgDb() {
  await ensurePgSchema()
  const client = await getPool().connect()
  try {
    const db = normalizeDb({
      products: await readRows(client, tableMap.products, 'ORDER BY (data->>\'id\')::TEXT'),
      workers: await readRows(client, tableMap.workers, 'ORDER BY (data->>\'id\')::TEXT'),
      orders: await readRows(client, tableMap.orders, 'ORDER BY data->>\'createdAt\' DESC NULLS LAST, id DESC'),
      payments: await readRows(client, tableMap.payments, 'ORDER BY data->>\'createdAt\' DESC NULLS LAST, id DESC'),
      users: await readRows(client, tableMap.users, 'ORDER BY data->>\'createdAt\' DESC NULLS LAST, id DESC'),
      adminUsers: await readRows(client, tableMap.adminUsers, 'ORDER BY (data->>\'username\')::TEXT'),
      operationLogs: await readRows(client, tableMap.operationLogs, 'ORDER BY data->>\'createdAt\' DESC NULLS LAST, id DESC')
    })
    if (!db.products.length && !db.workers.length && !db.adminUsers.length) {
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

async function writePgDb(db) {
  await ensurePgSchema()
  const normalized = normalizeDb(db)
  const client = await getPool().connect()
  try {
    await client.query('BEGIN')
    for (const [key, table] of Object.entries(tableMap)) {
      await upsertCollection(client, table, normalized[key])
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
  if (databaseUrl) return readPgDb()
  ensureDataFile()
  return normalizeDb(JSON.parse(fs.readFileSync(dataFile, 'utf8')))
}

async function writeDb(db) {
  if (databaseUrl) return writePgDb(db)
  fs.writeFileSync(dataFile, JSON.stringify(normalizeDb(db), null, 2))
}

async function checkDb() {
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
  return {
    id: worker.id,
    codeName: worker.codeName,
    level: worker.level,
    status: worker.status,
    platforms: worker.platforms,
    maps: worker.maps,
    tags: worker.tags,
    hourPrice: worker.hourPrice,
    rating: worker.rating,
    servedCount: worker.servedCount,
    canBeSelected: worker.status === '可接单' && worker.canBeSelected
  }
}

function addOperationLog(db, actor, action, targetType, targetId, detail) {
  db.operationLogs.unshift({
    id: `LOG${Date.now()}`,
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
