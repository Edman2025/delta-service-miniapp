const http = require('http')
const https = require('https')
const fs = require('fs')
const path = require('path')
const crypto = require('crypto')
const {
  addOperationLog,
  checkDb,
  nextOrderId,
  nowText,
  publicWorker,
  readDb,
  writeDb
} = require('./store')

const port = Number(process.env.PORT || 8787)
const WECHAT_APPID = process.env.WECHAT_APPID || 'wx6cbd22eda02265b5'
const WECHAT_APP_SECRET = process.env.WECHAT_APP_SECRET || ''
const USER_TOKEN_SECRET = process.env.USER_TOKEN_SECRET || process.env.ADMIN_PASSWORD || 'replace-user-token-secret'
const ADMIN_TOKEN_SECRET = process.env.ADMIN_TOKEN_SECRET || USER_TOKEN_SECRET
const WECHAT_MCH_ID = process.env.WECHAT_MCH_ID || ''
const WECHAT_PAY_SERIAL_NO = process.env.WECHAT_PAY_SERIAL_NO || ''
const WECHAT_PAY_PRIVATE_KEY_PATH = process.env.WECHAT_PAY_PRIVATE_KEY_PATH || ''
const WECHAT_PAY_PRIVATE_KEY = process.env.WECHAT_PAY_PRIVATE_KEY || ''
const WECHAT_PAY_PUBLIC_KEY_ID = process.env.WECHAT_PAY_PUBLIC_KEY_ID || ''
const WECHAT_PAY_PLATFORM_PUBLIC_KEY_PATH = process.env.WECHAT_PAY_PLATFORM_PUBLIC_KEY_PATH || ''
const WECHAT_PAY_PLATFORM_PUBLIC_KEY = process.env.WECHAT_PAY_PLATFORM_PUBLIC_KEY || ''
const WECHAT_PAY_NOTIFY_URL = process.env.WECHAT_PAY_NOTIFY_URL || ''
const WECHAT_REFUND_NOTIFY_URL = process.env.WECHAT_REFUND_NOTIFY_URL || ''
const WECHAT_PAY_API_V3_KEY = process.env.WECHAT_PAY_API_V3_KEY || ''
const NODE_ENV = process.env.NODE_ENV || 'development'
const ALERT_WEBHOOK_URL = process.env.ALERT_WEBHOOK_URL || ''
const BACKUP_DIR = process.env.DELTA_BACKUP_DIR || '/opt/delta-service-miniapp/backups'
const CORS_ALLOW_ORIGINS = (process.env.CORS_ALLOW_ORIGINS || 'https://admin-delta.xunlian.co,https://api-delta.xunlian.co')
  .split(',')
  .map(item => item.trim())
  .filter(Boolean)
const wechatPlatformCertificates = new Map()
const adminDir = path.join(__dirname, '..', 'admin')
const uploadDir = path.join(__dirname, '..', 'uploads')
const avatarDir = path.join(uploadDir, 'avatars')
const rateBuckets = new Map()
const rolePermissions = {
  超级管理员: ['*'],
  运营: ['dashboard:read', 'orders:read', 'orders:write', 'workers:read', 'workers:write', 'products:read', 'products:write', 'logs:read'],
  派单员: ['dashboard:read', 'orders:read', 'orders:write', 'workers:read'],
  客服: ['dashboard:read', 'orders:read', 'orders:write', 'logs:read'],
  财务: ['dashboard:read', 'orders:read', 'payments:read', 'payments:write', 'logs:read']
}

function resolveCorsOrigin(req) {
  const origin = req.headers.origin || ''
  if (!origin) return '*'
  if (NODE_ENV !== 'production') return origin
  return CORS_ALLOW_ORIGINS.includes(origin) ? origin : CORS_ALLOW_ORIGINS[0] || origin
}

function send(reqOrRes, resOrStatus, statusOrData, dataOrHeaders, maybeHeaders = {}) {
  const hasReq = reqOrRes && reqOrRes.headers && resOrStatus && typeof resOrStatus.writeHead === 'function'
  const req = hasReq ? reqOrRes : { headers: {} }
  const res = hasReq ? resOrStatus : reqOrRes
  const statusCode = hasReq ? statusOrData : resOrStatus
  const data = hasReq ? dataOrHeaders : statusOrData
  const headers = hasReq ? maybeHeaders : (dataOrHeaders || {})
  res.writeHead(statusCode, {
    'content-type': 'application/json; charset=utf-8',
    'access-control-allow-origin': resolveCorsOrigin(req),
    'access-control-allow-methods': 'GET,POST,PUT,DELETE,OPTIONS',
    'access-control-allow-headers': 'content-type,authorization',
    ...headers
  })
  res.end(JSON.stringify(data))
}

function sendError(res, statusCode, message) {
  send(res, statusCode, { ok: false, message })
}

function assertProductionConfig() {
  if (NODE_ENV !== 'production') return
  const missing = []
  if (!process.env.DATABASE_URL) missing.push('DATABASE_URL')
  if (!process.env.USER_TOKEN_SECRET || USER_TOKEN_SECRET === 'replace-user-token-secret') missing.push('USER_TOKEN_SECRET')
  if (!process.env.ADMIN_TOKEN_SECRET && ADMIN_TOKEN_SECRET === USER_TOKEN_SECRET) missing.push('ADMIN_TOKEN_SECRET')
  if (missing.length) {
    throw new Error(`Production configuration missing: ${missing.join(', ')}`)
  }
}

function getClientIp(req) {
  const forwarded = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim()
  return forwarded || req.socket.remoteAddress || 'unknown'
}

function isRateLimited(req) {
  const windowMs = 60 * 1000
  const maxRequests = Number(process.env.RATE_LIMIT_PER_MINUTE || 240)
  const now = Date.now()
  const key = `${getClientIp(req)}:${req.url.split('?')[0]}`
  const bucket = rateBuckets.get(key) || { count: 0, resetAt: now + windowMs }
  if (bucket.resetAt <= now) {
    bucket.count = 0
    bucket.resetAt = now + windowMs
  }
  bucket.count += 1
  rateBuckets.set(key, bucket)
  if (rateBuckets.size > 2000) {
    for (const [bucketKey, value] of rateBuckets.entries()) {
      if (value.resetAt <= now) rateBuckets.delete(bucketKey)
    }
  }
  return bucket.count > maxRequests
}

function readRawBody(req) {
  return new Promise((resolve, reject) => {
    let raw = ''
    let rejected = false
    req.on('data', chunk => {
      if (rejected) return
      raw += chunk
      if (raw.length > 5 * 1024 * 1024) {
        rejected = true
        reject(new Error('request body too large'))
      }
    })
    req.on('end', () => {
      if (rejected) return
      resolve(raw)
    })
    req.on('error', reject)
  })
}

function sendFile(req, res, filePath, contentType) {
  fs.readFile(filePath, (error, content) => {
    if (error) {
      sendError(res, error.code === 'ENOENT' ? 404 : 500, error.code === 'ENOENT' ? '文件不存在' : '文件读取失败')
      return
    }
    res.writeHead(200, {
      'content-type': contentType,
      'cache-control': 'public, max-age=31536000, immutable',
      'access-control-allow-origin': resolveCorsOrigin(req)
    })
    res.end(content)
  })
}

async function readBody(req) {
  const raw = await readRawBody(req)
  if (!raw) return {}
  try {
    return JSON.parse(raw)
  } catch (error) {
    throw new Error('invalid json body')
  }
}

function getTokenUser(req) {
  const header = req.headers.authorization || ''
  const token = header.startsWith('Bearer ') ? header.slice(7) : ''
  return verifyAdminToken(token)
}

function base64url(input) {
  return Buffer.from(input).toString('base64').replace(/=/g, '').replace(/\+/g, '-').replace(/\//g, '_')
}

function signPayload(payload) {
  return crypto.createHmac('sha256', USER_TOKEN_SECRET).update(payload).digest('base64').replace(/=/g, '').replace(/\+/g, '-').replace(/\//g, '_')
}

function signAdminPayload(payload) {
  return crypto.createHmac('sha256', ADMIN_TOKEN_SECRET).update(payload).digest('base64').replace(/=/g, '').replace(/\+/g, '-').replace(/\//g, '_')
}

function createUserToken(user) {
  const payload = base64url(JSON.stringify({
    id: user.id,
    openid: user.openid,
    exp: Date.now() + 1000 * 60 * 60 * 24 * 30
  }))
  return `${payload}.${signPayload(payload)}`
}

function verifyUserToken(req) {
  const header = req.headers.authorization || ''
  const token = header.startsWith('Bearer ') ? header.slice(7) : ''
  if (!token || !token.includes('.')) return null
  const [payload, signature] = token.split('.')
  if (signPayload(payload) !== signature) return null
  try {
    const data = JSON.parse(Buffer.from(payload.replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString('utf8'))
    if (!data.exp || Date.now() > data.exp) return null
    return data
  } catch (error) {
    return null
  }
}

function createAdminToken(user) {
  const payload = base64url(JSON.stringify({
    id: user.id,
    username: user.username,
    role: user.role,
    permissions: getRolePermissions(user.role),
    exp: Date.now() + 1000 * 60 * 60 * 12
  }))
  return `${payload}.${signAdminPayload(payload)}`
}

function verifyAdminToken(token) {
  if (!token || !token.includes('.')) return null
  const [payload, signature] = token.split('.')
  if (signAdminPayload(payload) !== signature) return null
  try {
    const data = JSON.parse(Buffer.from(payload.replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString('utf8'))
    if (!data.exp || Date.now() > data.exp) return null
    return data
  } catch (error) {
    return null
  }
}

function hashPassword(password, salt = crypto.randomBytes(16).toString('hex')) {
  const hash = crypto.pbkdf2Sync(String(password), salt, 210000, 32, 'sha256').toString('hex')
  return `pbkdf2_sha256$210000$${salt}$${hash}`
}

function verifyPassword(password, passwordHash) {
  if (!passwordHash || !passwordHash.startsWith('pbkdf2_sha256$')) return false
  const [, iterationsText, salt, expected] = passwordHash.split('$')
  if (!iterationsText || !salt || !expected || expected.length !== 64) return false
  const actual = crypto.pbkdf2Sync(String(password), salt, Number(iterationsText), 32, 'sha256').toString('hex')
  return crypto.timingSafeEqual(Buffer.from(actual, 'hex'), Buffer.from(expected, 'hex'))
}

function verifyAdminPassword(user, password) {
  if (user.passwordHash && verifyPassword(password, user.passwordHash)) return true
  return Boolean(user.password && user.password === password)
}

function migrateAdminPassword(user, password) {
  user.passwordHash = hashPassword(password)
  delete user.password
  user.updatedAt = nowText()
}

function requireUser(req, res) {
  const user = verifyUserToken(req)
  if (!user) {
    sendError(res, 401, '请先完成微信登录')
    return null
  }
  return user
}

function requireAdmin(req, res) {
  const user = getTokenUser(req)
  if (!user) {
    sendError(res, 401, '后台登录已失效')
    return null
  }
  return user
}

function getRolePermissions(role) {
  return rolePermissions[role] || []
}

function publicAdminUser(user) {
  return {
    id: user.id,
    username: user.username,
    role: user.role,
    enabled: user.enabled !== false,
    createdAt: user.createdAt || '',
    updatedAt: user.updatedAt || ''
  }
}

function canAdmin(admin, permission) {
  const permissions = admin.permissions || getRolePermissions(admin.role)
  return permissions.includes('*') || permissions.includes(permission)
}

function requirePermission(admin, res, permission) {
  if (!canAdmin(admin, permission)) {
    sendError(res, 403, '无权执行该操作')
    return false
  }
  return true
}

function parseUrl(req) {
  return new URL(req.url, `http://${req.headers.host || '127.0.0.1'}`)
}

function parseLogTimeText(value) {
  if (!value || typeof value !== 'string') return null
  const normalized = value.trim().replace(' ', 'T')
  const parsed = new Date(normalized)
  if (Number.isNaN(parsed.getTime())) return null
  return parsed.getTime()
}

function filterOperationLogs(db, query = {}) {
  const keyword = String(query.keyword || '').trim().toLowerCase()
  const action = String(query.action || '').trim()
  const targetType = String(query.targetType || '').trim()
  const fromAt = parseLogTimeText(query.fromAt || '')
  const toAt = parseLogTimeText(query.toAt || '')
  return db.operationLogs.filter(log => {
    if (action && action !== '全部' && log.action !== action) return false
    if (targetType && targetType !== '全部' && log.targetType !== targetType) return false
    const createdAtValue = parseLogTimeText(log.createdAt)
    if (fromAt !== null && createdAtValue !== null && createdAtValue < fromAt) return false
    if (toAt !== null && createdAtValue !== null && createdAtValue > toAt) return false
    if (!keyword) return true
    const haystack = [
      log.actor,
      log.action,
      log.targetType,
      log.targetId,
      log.detail,
      log.id
    ].map(item => String(item || '').toLowerCase())
    return haystack.some(item => item.includes(keyword))
  })
}

function getLatestBackupInfo() {
  try {
    const latestPath = path.join(BACKUP_DIR, 'latest.json')
    if (fs.existsSync(latestPath)) {
      const info = JSON.parse(fs.readFileSync(latestPath, 'utf8'))
      return { ok: true, ...info }
    }
    if (!fs.existsSync(BACKUP_DIR)) return { ok: false, message: '备份目录不存在', backupDir: BACKUP_DIR }
    const files = fs.readdirSync(BACKUP_DIR)
      .filter(file => /\.(dump|gz)$/.test(file))
      .map(file => {
        const fullPath = path.join(BACKUP_DIR, file)
        const stat = fs.statSync(fullPath)
        return {
          file,
          path: fullPath,
          size: stat.size,
          createdAt: stat.mtime.toISOString()
        }
      })
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
    return files[0] ? { ok: true, ...files[0], backupDir: BACKUP_DIR } : { ok: false, message: '暂无备份文件', backupDir: BACKUP_DIR }
  } catch (error) {
    return { ok: false, message: error.message, backupDir: BACKUP_DIR }
  }
}

function countRecentLogs(db, predicate, windowMs) {
  const since = Date.now() - windowMs
  return db.operationLogs.filter(log => {
    const createdAt = parseLogTimeText(log.createdAt)
    return createdAt !== null && createdAt >= since && predicate(log)
  }).length
}

async function postJsonWebhook(webhookUrl, payload) {
  if (!webhookUrl) return
  const parsed = new URL(webhookUrl)
  const body = JSON.stringify(payload)
  const client = parsed.protocol === 'http:' ? http : https
  await new Promise((resolve, reject) => {
    const req = client.request({
      hostname: parsed.hostname,
      port: parsed.port || (parsed.protocol === 'http:' ? 80 : 443),
      path: `${parsed.pathname}${parsed.search}`,
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'content-length': Buffer.byteLength(body)
      },
      timeout: 5000
    }, res => {
      res.resume()
      res.on('end', resolve)
    })
    req.on('timeout', () => {
      req.destroy(new Error('alert webhook timeout'))
    })
    req.on('error', reject)
    req.write(body)
    req.end()
  })
}

async function sendAlert(title, detail, extra = {}) {
  if (!ALERT_WEBHOOK_URL) return
  try {
    await postJsonWebhook(ALERT_WEBHOOK_URL, {
      title,
      detail,
      service: 'delta-service-miniapp',
      env: NODE_ENV,
      time: nowText(),
      ...extra
    })
  } catch (error) {
    console.error('alert webhook failed', error)
  }
}

async function recordNotifyFailure(db, type, error, rawBody) {
  const targetType = type === 'refund' ? 'wechat_refund_notify' : 'wechat_pay_notify'
  const action = type === 'refund' ? 'refund_notify_failed' : 'payment_notify_failed'
  const detail = `${error.message || '通知处理失败'}${rawBody ? `；body=${String(rawBody).slice(0, 500)}` : ''}`
  addOperationLog(db, type === 'refund' ? 'wechat_refund' : 'wechat_pay', action, targetType, '-', detail)
  await writeDb(db)
  await sendAlert(type === 'refund' ? '微信退款回调失败' : '微信支付回调失败', detail, { action, targetType })
}

async function buildMonitoringSnapshot(db) {
  const dbStatus = await checkDb()
  const backup = getLatestBackupInfo()
  const now = Date.now()
  const pendingPaymentOver30m = db.orders.filter(order => {
    if (order.paymentStatus !== '待支付') return false
    const createdAt = parseLogTimeText(order.createdAt)
    return createdAt !== null && now - createdAt > 30 * 60 * 1000
  }).length
  const paidPendingDispatchOver30m = db.orders.filter(order => {
    if (order.paymentStatus !== '已支付' || !['待派单', '派单中'].includes(order.status)) return false
    const paidAt = parseLogTimeText(order.paidAt || order.updatedAt || order.createdAt)
    return paidAt !== null && now - paidAt > 30 * 60 * 1000
  }).length
  const failedPayNotify24h = countRecentLogs(db, log => log.action === 'payment_notify_failed', 24 * 60 * 60 * 1000)
  const failedRefundNotify24h = countRecentLogs(db, log => log.action === 'refund_notify_failed', 24 * 60 * 60 * 1000)
  const backupAgeMs = backup.createdAt ? now - new Date(backup.createdAt).getTime() : null
  const alerts = [
    !dbStatus.ok ? '数据库连接异常' : '',
    failedPayNotify24h ? `24小时内微信支付回调失败 ${failedPayNotify24h} 次` : '',
    failedRefundNotify24h ? `24小时内微信退款回调失败 ${failedRefundNotify24h} 次` : '',
    pendingPaymentOver30m ? `待支付超过30分钟订单 ${pendingPaymentOver30m} 笔` : '',
    paidPendingDispatchOver30m ? `已支付待派单超过30分钟订单 ${paidPendingDispatchOver30m} 笔` : '',
    !backup.ok ? `备份异常：${backup.message || '未知错误'}` : '',
    backupAgeMs !== null && backupAgeMs > 26 * 60 * 60 * 1000 ? '最近备份超过26小时' : ''
  ].filter(Boolean)
  return {
    status: alerts.length ? 'warning' : 'ok',
    generatedAt: nowText(),
    db: dbStatus,
    alerts,
    metrics: {
      orderCount: db.orders.length,
      paymentCount: db.payments.length,
      pendingPaymentOver30m,
      paidPendingDispatchOver30m,
      failedPayNotify24h,
      failedRefundNotify24h,
      operationLogs: db.operationLogs.length
    },
    backup,
    runtime: {
      nodeEnv: NODE_ENV,
      uptimeSeconds: Math.round(process.uptime()),
      memory: process.memoryUsage(),
      pid: process.pid
    }
  }
}

function matchPath(pathname, pattern) {
  const pathParts = pathname.split('/').filter(Boolean)
  const patternParts = pattern.split('/').filter(Boolean)
  if (pathParts.length !== patternParts.length) return null
  const params = {}
  for (let i = 0; i < patternParts.length; i += 1) {
    const expected = patternParts[i]
    const actual = pathParts[i]
    if (expected.startsWith(':')) {
      params[expected.slice(1)] = decodeURIComponent(actual)
    } else if (expected !== actual) {
      return null
    }
  }
  return params
}

function serveAdmin(req, res, pathname) {
  const filePath = pathname === '/admin' || pathname === '/admin/'
    ? path.join(adminDir, 'index.html')
    : path.join(adminDir, pathname.replace('/admin/', ''))
  if (!filePath.startsWith(adminDir) || !fs.existsSync(filePath)) {
    res.writeHead(404)
    res.end('Not found')
    return true
  }
  const ext = path.extname(filePath)
  const contentTypes = {
    '.html': 'text/html; charset=utf-8',
    '.css': 'text/css; charset=utf-8',
    '.js': 'application/javascript; charset=utf-8'
  }
  res.writeHead(200, { 'content-type': contentTypes[ext] || 'text/plain; charset=utf-8' })
  res.end(fs.readFileSync(filePath))
  return true
}

function filterOrders(db, url) {
  const status = url.searchParams.get('status')
  const keyword = url.searchParams.get('keyword')
  return db.orders.filter(order => {
    const statusMatched = !status || status === '全部' || order.status === status
    const keywordMatched = !keyword ||
      order.id.includes(keyword) ||
      order.productName.includes(keyword) ||
      (order.contact && Object.values(order.contact).join(' ').includes(keyword))
    return statusMatched && keywordMatched
  })
}

function orderSnapshot(db, order) {
  const selectedWorker = db.workers.find(worker => worker.id === order.selectedWorkerId)
  const assignedWorker = db.workers.find(worker => worker.id === order.assignedWorkerId)
  const product = db.products.find(item => String(item.id) === String(order.productId))
  return {
    ...order,
    product,
    selectedWorker: selectedWorker ? publicWorker(selectedWorker) : null,
    assignedWorker: assignedWorker ? publicWorker(assignedWorker) : null
  }
}

function ensureOrderCollections(order) {
  if (!Array.isArray(order.internalNotes)) order.internalNotes = []
  if (!Array.isArray(order.serviceLogs)) order.serviceLogs = Array.isArray(order.logs) ? [...order.logs] : []
}

function orderDetailSnapshot(db, order) {
  ensureOrderCollections(order)
  const snapshot = orderSnapshot(db, order)
  const product = db.products.find(item => String(item.id) === String(order.productId))
  return {
    ...snapshot,
    productSnapshot: product || null,
    internalNotes: order.internalNotes,
    serviceLogs: order.serviceLogs
  }
}

function addRefundTimeline(payment, action, actor, detail) {
  if (!payment.refund) payment.refund = {}
  if (!Array.isArray(payment.refund.timeline)) payment.refund.timeline = []
  payment.refund.timeline.unshift({
    time: nowText(),
    action,
    actor: actor || 'system',
    detail
  })
}

function publicOrders(db, url, user) {
  const status = url.searchParams.get('status')
  return db.orders
    .filter(order => order.userId === user.id)
    .filter(order => !status || status === '全部' || order.status === status)
    .map(order => orderSnapshot(db, order))
}

function uniqueValues(items, getter) {
  return Array.from(new Set(items.flatMap(item => {
    const value = getter(item)
    if (Array.isArray(value)) return value
    return value ? [value] : []
  }).filter(Boolean)))
}

function isPublicWorker(worker) {
  return worker && worker.frontVisible !== false && !['休息', '停用', '封禁', '黑名单', '下线'].includes(worker.status)
}

function publicProduct(db, product) {
  const recommendedWorkers = db.workers
    .filter(isPublicWorker)
    .filter(worker => worker.status === '可接单' && worker.canBeSelected)
    .filter(worker => {
      if (!product.type) return true
      return !Array.isArray(worker.serviceTypes) || !worker.serviceTypes.length || worker.serviceTypes.includes(product.type)
    })
    .slice(0, 4)
    .map(publicWorker)
  return {
    allowWorkerSelection: product.allowWorkerSelection !== false,
    recommendedWorkers,
    ...product
  }
}

function filterProducts(db, url) {
  const query = Object.fromEntries(url.searchParams.entries())
  const keyword = String(query.keyword || '').trim().toLowerCase()
  return db.products
    .filter(item => item.status === '上架')
    .filter(item => !query.type || query.type === '全部' || item.type === query.type)
    .filter(item => !query.platform || query.platform === '全部' || item.platform === query.platform)
    .filter(item => !query.mode || query.mode === '全部' || item.mode === query.mode)
    .filter(item => {
      if (!keyword) return true
      return [item.name, item.desc, item.serviceScope, item.type, item.platform, item.mode, ...(item.tags || [])]
        .join(' ')
        .toLowerCase()
        .includes(keyword)
    })
    .sort((a, b) => {
      if (query.sort === '价格升序') return Number(a.price || 0) - Number(b.price || 0)
      if (query.sort === '价格降序') return Number(b.price || 0) - Number(a.price || 0)
      return 0
    })
}

function filterWorkers(db, url) {
  const query = Object.fromEntries(url.searchParams.entries())
  const keyword = String(query.keyword || '').trim().toLowerCase()
  return db.workers
    .filter(isPublicWorker)
    .filter(item => !query.status || query.status === '全部' || item.status === query.status)
    .filter(item => !query.serviceType || query.serviceType === '全部' || (item.serviceTypes || []).includes(query.serviceType))
    .filter(item => !query.platform || query.platform === '全部' || (item.platforms || []).includes(query.platform))
    .filter(item => !query.map || query.map === '全部' || (item.maps || []).includes(query.map) || (item.maps || []).includes('全地图'))
    .filter(item => !query.difficulty || query.difficulty === '全部' || (item.difficulties || []).includes(query.difficulty))
    .filter(item => {
      if (!keyword) return true
      return [
        item.codeName,
        item.level,
        item.status,
        item.intro,
        item.role,
        ...(item.maps || []),
        ...(item.tags || []),
        ...(item.serviceTypes || [])
      ].join(' ').toLowerCase().includes(keyword)
    })
    .sort((a, b) => {
      if (query.sort === '在线优先') return Number(b.status === '可接单') - Number(a.status === '可接单')
      if (query.sort === '评分最高') return Number(b.rating || 0) - Number(a.rating || 0)
      if (query.sort === '服务最多') return Number(b.servedCount || 0) - Number(a.servedCount || 0)
      if (query.sort === '价格升序') return Number(a.hourPrice || 0) - Number(b.hourPrice || 0)
      if (query.sort === '价格降序') return Number(b.hourPrice || 0) - Number(a.hourPrice || 0)
      return Number(b.status === '可接单' && b.canBeSelected) - Number(a.status === '可接单' && a.canBeSelected)
    })
}

function buildFilterConfig(db) {
  const publicProducts = db.products.filter(item => item.status === '上架')
  const publicWorkers = db.workers.filter(isPublicWorker)
  return {
    categories: ['全部', ...uniqueValues(publicProducts, item => item.type)],
    platforms: ['全部', ...uniqueValues(publicProducts, item => item.platform), ...uniqueValues(publicWorkers, item => item.platforms)]
      .filter((item, index, list) => list.indexOf(item) === index),
    modes: ['全部', ...uniqueValues(publicProducts, item => item.mode)],
    priceRanges: ['全部', '100 以下', '100-300', '300-800', '800 以上'],
    sortOptions: ['推荐', '销量', '价格升序', '价格降序', '最新上架'],
    workerStatuses: ['全部', '可接单', '可预约', '忙碌'],
    workerMaps: ['全部', ...uniqueValues(publicWorkers, item => item.maps)],
    workerDifficulties: ['全部', ...uniqueValues(publicWorkers, item => item.difficulties)],
    workerSortOptions: ['推荐', '在线优先', '评分最高', '服务最多', '价格升序', '价格降序']
  }
}

function buildOrderPreview(db, body) {
  const product = db.products.find(item => String(item.id) === String(body.productId))
  if (!product || product.status !== '上架') {
    return { ok: false, statusCode: 400, message: '商品不可下单' }
  }
  const selectedWorkerId = body.selectedWorkerId || ''
  const reserveWorker = !!body.reserveWorker
  const selectedWorker = selectedWorkerId ? db.workers.find(item => item.id === selectedWorkerId) : null
  if (selectedWorkerId && !selectedWorker) {
    return { ok: false, statusCode: 404, message: '指定护航人员不存在' }
  }
  let selectionValid = true
  let canPay = true
  let dispatchType = selectedWorker ? (reserveWorker ? 'reservation' : 'selected_worker') : 'platform'
  let selectionNotice = selectedWorker ? '支付后将优先由该护航接单，超时未接可改派或退款。' : '支付后由平台派单员分配合适护航。'
  if (selectedWorker) {
    if (!isPublicWorker(selectedWorker)) {
      selectionValid = false
      canPay = false
      selectionNotice = '该护航当前不可展示或不可下单，请重新选择。'
    } else if (reserveWorker) {
      if (selectedWorker.status !== '可预约') {
        selectionValid = false
        canPay = false
        selectionNotice = '该护航当前不可预约，请重新选择。'
      }
    } else if (selectedWorker.status !== '可接单' || !selectedWorker.canBeSelected) {
      selectionValid = false
      canPay = false
      selectionNotice = '该护航当前不可即时指定，请选择可接单护航或改为平台派单。'
    }
  }
  const productAmount = Number(product.price || 0)
  const workerAmount = selectedWorker ? Number(selectedWorker.hourPrice || selectedWorker.price || 0) : 0
  const discountAmount = 0
  const payAmount = productAmount + workerAmount - discountAmount
  return {
    ok: true,
    product,
    selectedWorker,
    dispatchType,
    preview: {
      productAmount,
      workerAmount,
      discountAmount,
      payAmount,
      selectedWorker: selectedWorker ? publicWorker(selectedWorker) : null,
      selectionValid,
      canPay,
      selectionNotice
    }
  }
}

const orderTransitions = {
  待支付: ['已取消', '待派单', '派单中'],
  待派单: ['派单中', '已接单', '售后中', '已取消'],
  派单中: ['已接单', '待派单', '售后中', '已取消'],
  已接单: ['服务中', '待派单', '售后中', '已取消'],
  服务中: ['待确认', '售后中'],
  待确认: ['已完成', '售后中'],
  已完成: ['售后中'],
  售后中: ['已完成', '已取消'],
  已取消: []
}

function canTransitionOrder(order, nextStatus) {
  if (order.status === nextStatus) return true
  return (orderTransitions[order.status] || []).includes(nextStatus)
}

function requestWechatSession(code) {
  const url = `https://api.weixin.qq.com/sns/jscode2session?appid=${encodeURIComponent(WECHAT_APPID)}&secret=${encodeURIComponent(WECHAT_APP_SECRET)}&js_code=${encodeURIComponent(code)}&grant_type=authorization_code`
  return new Promise((resolve, reject) => {
    https.get(url, res => {
      let raw = ''
      res.on('data', chunk => { raw += chunk })
      res.on('end', () => {
        try {
          const data = JSON.parse(raw)
          if (data.errcode) {
            reject(new Error(data.errmsg || '微信登录失败'))
            return
          }
          resolve(data)
        } catch (error) {
          reject(new Error('微信登录响应解析失败'))
        }
      })
    }).on('error', reject)
  })
}

function requestWechatAccessToken() {
  const url = `https://api.weixin.qq.com/cgi-bin/token?grant_type=client_credential&appid=${encodeURIComponent(WECHAT_APPID)}&secret=${encodeURIComponent(WECHAT_APP_SECRET)}`
  return new Promise((resolve, reject) => {
    https.get(url, res => {
      let raw = ''
      res.on('data', chunk => { raw += chunk })
      res.on('end', () => {
        try {
          const data = JSON.parse(raw)
          if (data.errcode) {
            reject(new Error(data.errmsg || '微信 access_token 获取失败'))
            return
          }
          resolve(data.access_token)
        } catch (error) {
          reject(new Error('微信 access_token 响应解析失败'))
        }
      })
    }).on('error', reject)
  })
}

async function requestWechatPhoneNumber(code) {
  const accessToken = await requestWechatAccessToken()
  const bodyText = JSON.stringify({ code })
  return new Promise((resolve, reject) => {
    const req = https.request({
      hostname: 'api.weixin.qq.com',
      path: `/wxa/business/getuserphonenumber?access_token=${encodeURIComponent(accessToken)}`,
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Content-Length': Buffer.byteLength(bodyText)
      }
    }, res => {
      let raw = ''
      res.on('data', chunk => { raw += chunk })
      res.on('end', () => {
        try {
          const data = JSON.parse(raw)
          if (data.errcode) {
            reject(new Error(data.errmsg || '手机号授权失败'))
            return
          }
          resolve(data.phone_info || {})
        } catch (error) {
          reject(new Error('手机号授权响应解析失败'))
        }
      })
    })
    req.on('error', reject)
    req.write(bodyText)
    req.end()
  })
}

function randomNonce(size = 16) {
  return crypto.randomBytes(size).toString('hex')
}

function getWechatPayPrivateKey() {
  if (WECHAT_PAY_PRIVATE_KEY) return WECHAT_PAY_PRIVATE_KEY.replace(/\\n/g, '\n')
  if (WECHAT_PAY_PRIVATE_KEY_PATH && fs.existsSync(WECHAT_PAY_PRIVATE_KEY_PATH)) {
    return fs.readFileSync(WECHAT_PAY_PRIVATE_KEY_PATH, 'utf8')
  }
  return ''
}

function getWechatPayPlatformPublicKey() {
  if (WECHAT_PAY_PLATFORM_PUBLIC_KEY) return WECHAT_PAY_PLATFORM_PUBLIC_KEY.replace(/\\n/g, '\n')
  if (WECHAT_PAY_PLATFORM_PUBLIC_KEY_PATH && fs.existsSync(WECHAT_PAY_PLATFORM_PUBLIC_KEY_PATH)) {
    return fs.readFileSync(WECHAT_PAY_PLATFORM_PUBLIC_KEY_PATH, 'utf8')
  }
  return ''
}

function assertWechatPayConfig() {
  const missing = []
  const mchId = NODE_ENV === 'test' ? process.env.WECHAT_MCH_ID : WECHAT_MCH_ID
  const serial = NODE_ENV === 'test' ? process.env.WECHAT_PAY_SERIAL_NO : WECHAT_PAY_SERIAL_NO
  const notifyUrl = NODE_ENV === 'test' ? process.env.WECHAT_PAY_NOTIFY_URL : WECHAT_PAY_NOTIFY_URL
  const hasKey = NODE_ENV === 'test'
    ? (process.env.WECHAT_PAY_PRIVATE_KEY || process.env.WECHAT_PAY_PRIVATE_KEY_PATH)
    : getWechatPayPrivateKey()
  if (!mchId) missing.push('WECHAT_MCH_ID')
  if (!serial) missing.push('WECHAT_PAY_SERIAL_NO')
  if (!notifyUrl) missing.push('WECHAT_PAY_NOTIFY_URL')
  if (!hasKey) missing.push('WECHAT_PAY_PRIVATE_KEY_PATH 或 WECHAT_PAY_PRIVATE_KEY')
  return missing
}

function assertWechatRefundConfig() {
  const missing = assertWechatPayConfig()
  const apiV3Key = NODE_ENV === 'test' ? process.env.WECHAT_PAY_API_V3_KEY : WECHAT_PAY_API_V3_KEY
  const refundNotifyUrl = NODE_ENV === 'test' ? process.env.WECHAT_REFUND_NOTIFY_URL : WECHAT_REFUND_NOTIFY_URL
  if (!apiV3Key) missing.push('WECHAT_PAY_API_V3_KEY')
  if (!refundNotifyUrl) missing.push('WECHAT_REFUND_NOTIFY_URL')
  return missing
}

function rsaSign(message) {
  if (NODE_ENV === 'test') return 'mock-signature-base64=='
  return crypto.createSign('RSA-SHA256').update(message).sign(getWechatPayPrivateKey(), 'base64')
}

function wechatPayRequest(method, requestPath, body) {
  if (NODE_ENV === 'test') {
    if (requestPath.startsWith('/v3/pay/transactions/out-trade-no/')) {
      return Promise.resolve({
        appid: WECHAT_APPID,
        mchid: WECHAT_MCH_ID,
        out_trade_no: decodeURIComponent(requestPath.split('/out-trade-no/')[1].split('?')[0]),
        transaction_id: process.env.WECHAT_PAY_MOCK_TRANSACTION_ID || 'wx_test_transaction_id',
        trade_state: process.env.WECHAT_PAY_MOCK_TRADE_STATE || 'NOTPAY',
        success_time: process.env.WECHAT_PAY_MOCK_SUCCESS_TIME || '2026-06-10T12:00:00+08:00'
      })
    }
    if (requestPath.startsWith('/v3/refund')) {
      return Promise.resolve({ refund_id: 'mock_refund_' + Date.now(), status: 'PROCESSING' })
    }
    return Promise.resolve({})
  }
  const bodyText = body ? JSON.stringify(body) : ''
  const timestamp = String(Math.floor(Date.now() / 1000))
  const nonce = randomNonce()
  const message = `${method}\n${requestPath}\n${timestamp}\n${nonce}\n${bodyText}\n`
  const signature = rsaSign(message)
  const authorization = `WECHATPAY2-SHA256-RSA2048 mchid="${WECHAT_MCH_ID}",nonce_str="${nonce}",timestamp="${timestamp}",serial_no="${WECHAT_PAY_SERIAL_NO}",signature="${signature}"`

  return new Promise((resolve, reject) => {
    const req = https.request({
      hostname: 'api.mch.weixin.qq.com',
      path: requestPath,
      method,
      headers: {
        Authorization: authorization,
        Accept: 'application/json',
        'User-Agent': 'delta-service-miniapp/1.0',
        'Content-Type': 'application/json',
        'Content-Length': Buffer.byteLength(bodyText)
      }
    }, res => {
      let raw = ''
      res.on('data', chunk => { raw += chunk })
      res.on('end', () => {
        let data = {}
        try {
          data = raw ? JSON.parse(raw) : {}
        } catch (error) {
          reject(new Error('微信支付响应解析失败'))
          return
        }
        if (res.statusCode >= 200 && res.statusCode < 300) {
          resolve(data)
          return
        }
        reject(new Error(data.message || data.code || '微信支付下单失败'))
      })
    })
    req.on('error', reject)
    if (bodyText) req.write(bodyText)
    req.end()
  })
}

function decryptWechatPayResourceText(resource) {
  if (!WECHAT_PAY_API_V3_KEY) throw new Error('服务端未配置 WECHAT_PAY_API_V3_KEY')
  if (!resource || resource.algorithm !== 'AEAD_AES_256_GCM') throw new Error('不支持的微信支付通知加密算法')
  const encrypted = Buffer.from(resource.ciphertext, 'base64')
  const authTag = encrypted.subarray(encrypted.length - 16)
  const data = encrypted.subarray(0, encrypted.length - 16)
  const decipher = crypto.createDecipheriv('aes-256-gcm', WECHAT_PAY_API_V3_KEY, resource.nonce)
  decipher.setAuthTag(authTag)
  if (resource.associated_data) decipher.setAAD(Buffer.from(resource.associated_data))
  const decrypted = Buffer.concat([decipher.update(data), decipher.final()])
  return decrypted.toString('utf8')
}

function decryptWechatPayResource(resource) {
  return JSON.parse(decryptWechatPayResourceText(resource))
}

async function syncWechatPlatformCertificates() {
  const result = await wechatPayRequest('GET', '/v3/certificates')
  ;(result.data || []).forEach(item => {
    const cert = decryptWechatPayResourceText(item.encrypt_certificate)
    wechatPlatformCertificates.set(item.serial_no, cert)
  })
}

async function getWechatPlatformCertificate(serialNo) {
  if (WECHAT_PAY_PUBLIC_KEY_ID && serialNo === WECHAT_PAY_PUBLIC_KEY_ID) {
    return getWechatPayPlatformPublicKey()
  }
  if (!wechatPlatformCertificates.has(serialNo)) await syncWechatPlatformCertificates()
  return wechatPlatformCertificates.get(serialNo)
}

async function verifyWechatPayNotify(req, rawBody) {
  const serialNo = req.headers['wechatpay-serial']
  const signature = req.headers['wechatpay-signature']
  const timestamp = req.headers['wechatpay-timestamp']
  const nonce = req.headers['wechatpay-nonce']
  if (!serialNo || !signature || !timestamp || !nonce) throw new Error('微信支付通知缺少验签头')
  const certificate = await getWechatPlatformCertificate(serialNo)
  if (!certificate) throw new Error('未找到匹配的微信支付平台证书')
  const verify = crypto.createVerify('RSA-SHA256')
  verify.update(`${timestamp}\n${nonce}\n${rawBody}\n`)
  if (!verify.verify(certificate, signature, 'base64')) throw new Error('微信支付通知验签失败')
}

function sendWechatPayNotify(res, ok, message) {
  res.writeHead(ok ? 200 : 500, { 'content-type': 'application/json; charset=utf-8' })
  res.end(JSON.stringify({ code: ok ? 'SUCCESS' : 'FAIL', message: message || (ok ? '成功' : '失败') }))
}

function applyPaidOrder(db, trade) {
  if (!trade || trade.appid !== WECHAT_APPID || trade.mchid !== WECHAT_MCH_ID) {
    throw new Error('微信支付通知商户信息不匹配')
  }
  const order = db.orders.find(item => item.id === trade.out_trade_no)
  if (!order) throw new Error('微信支付通知订单不存在')
  const paidAt = trade.success_time ? trade.success_time.replace('T', ' ').replace(/\+.*/, '') : nowText()
  if (trade.trade_state === 'SUCCESS' && order.paymentStatus !== '已支付') {
    order.paymentStatus = '已支付'
    order.status = order.dispatchType === 'selected_worker' ? '派单中' : '待派单'
    order.paidAt = paidAt
    order.updatedAt = nowText()
    order.logs.unshift({ time: nowText(), text: '微信支付回调确认成功，订单进入派单流程' })
  }
  if (!Array.isArray(db.payments)) db.payments = []
  let payment = db.payments.find(item => item.orderId === order.id && item.status !== '已支付')
  if (!payment) {
    payment = { id: `PAY${Date.now()}`, orderId: order.id, channel: 'wechat_jsapi', amount: order.amount }
    db.payments.unshift(payment)
  }
  payment.status = trade.trade_state === 'SUCCESS' ? '已支付' : trade.trade_state
  payment.transactionId = trade.transaction_id || payment.transactionId || ''
  payment.paidAt = trade.trade_state === 'SUCCESS' ? paidAt : payment.paidAt || ''
  payment.updatedAt = nowText()
  addOperationLog(db, 'wechat_pay', 'payment_notify', 'order', order.id, `微信支付通知：${trade.trade_state}`)
}

function applyRefundNotify(db, refundTrade) {
  const outRefundNo = refundTrade.out_refund_no || ''
  if (!outRefundNo) throw new Error('微信退款通知缺少退款单号')
  const payment = db.payments.find(item => item.refund && item.refund.outRefundNo === outRefundNo)
  if (!payment) throw new Error('微信退款通知支付单不存在')
  const status = refundTrade.refund_status || refundTrade.status || ''
  if (!payment.refund) payment.refund = {}
  payment.refund.refundId = refundTrade.refund_id || payment.refund.refundId || ''
  payment.refund.wechatStatus = status
  payment.refund.updatedAt = nowText()
  if (status === 'SUCCESS') {
    payment.status = '已退款'
    payment.refund.status = '已完成'
    payment.refund.completedBy = 'wechat_refund'
    payment.refund.completedAt = refundTrade.success_time ? refundTrade.success_time.replace('T', ' ').replace(/\+.*/, '') : nowText()
    payment.refundedAt = payment.refund.completedAt
    addRefundTimeline(payment, 'wechat_refund_success', 'wechat_refund', `微信退款完成：${outRefundNo}`)
  } else if (status === 'ABNORMAL' || status === 'CLOSED') {
    payment.status = '已支付'
    payment.refund.status = '异常'
    addRefundTimeline(payment, 'wechat_refund_abnormal', 'wechat_refund', `微信退款状态异常：${status}`)
  } else {
    payment.status = wechatRefund.status === 'SUCCESS' ? '已退款' : '退款中'
    payment.refund.status = '处理中'
    addRefundTimeline(payment, 'wechat_refund_processing', 'wechat_refund', `微信退款处理中：${status || '-'}`)
  }
  payment.updatedAt = nowText()
  addOperationLog(db, 'wechat_refund', 'refund_notify', 'payment', payment.id, `微信退款通知：${status || '-'}`)
}

function buildClientPaymentParams(prepayId) {
  const timeStamp = String(Math.floor(Date.now() / 1000))
  const nonceStr = randomNonce()
  const packageValue = `prepay_id=${prepayId}`
  const paySign = rsaSign(`${WECHAT_APPID}\n${timeStamp}\n${nonceStr}\n${packageValue}\n`)
  return {
    timeStamp,
    nonceStr,
    package: packageValue,
    signType: 'RSA',
    paySign
  }
}

function parsePrepayId(prepayPackage) {
  const match = String(prepayPackage || '').match(/^prepay_id=(.+)$/)
  return match ? match[1] : ''
}

async function createWechatPrepay(order, user) {
  const body = {
    appid: WECHAT_APPID,
    mchid: WECHAT_MCH_ID,
    description: order.productName.slice(0, 127),
    out_trade_no: order.id,
    notify_url: WECHAT_PAY_NOTIFY_URL,
    amount: {
      total: Math.round(Number(order.amount) * 100),
      currency: 'CNY'
    },
    payer: {
      openid: user.openid
    }
  }
  const result = await wechatPayRequest('POST', '/v3/pay/transactions/jsapi', body)
  return buildClientPaymentParams(result.prepay_id)
}

async function queryWechatOrder(outTradeNo) {
  return wechatPayRequest(
    'GET',
    `/v3/pay/transactions/out-trade-no/${encodeURIComponent(outTradeNo)}?mchid=${encodeURIComponent(WECHAT_MCH_ID)}`
  )
}

async function createWechatRefund(payment, amount, reason) {
  const outRefundNo = payment.refund?.outRefundNo || `RF${Date.now()}${crypto.randomBytes(3).toString('hex').toUpperCase()}`
  const body = {
    transaction_id: payment.transactionId || undefined,
    out_trade_no: payment.orderId,
    out_refund_no: outRefundNo,
    reason: reason || '用户申请退款',
    notify_url: WECHAT_REFUND_NOTIFY_URL,
    amount: {
      refund: Math.round(Number(amount) * 100),
      total: Math.round(Number(payment.amount) * 100),
      currency: 'CNY'
    }
  }
  const result = await wechatPayRequest('POST', '/v3/refund/domestic/refunds', body)
  return {
    outRefundNo,
    refundId: result.refund_id || '',
    status: result.status || 'PROCESSING',
    raw: result
  }
}

function upsertWechatUser(db, session) {
  if (!Array.isArray(db.users)) db.users = []
  const openid = session.openid
  const unionid = session.unionid || ''
  let user = db.users.find(item => item.openid === openid)
  if (!user) {
    user = {
      id: `user_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`,
      openid,
      unionid,
      nickName: '',
      avatarUrl: '',
      createdAt: nowText(),
      updatedAt: nowText()
    }
    db.users.unshift(user)
  } else {
    user.unionid = unionid || user.unionid
    user.updatedAt = nowText()
  }
  return user
}

async function handlePublic(req, res, url) {
  const db = await readDb()

  if (req.method === 'GET' && url.pathname === '/api/health') {
    const dbStatus = await checkDb()
    return send(res, 200, { ok: true, service: 'delta-service-api', time: nowText(), db: dbStatus })
  }

  if (req.method === 'GET' && url.pathname.startsWith('/uploads/avatars/')) {
    const fileName = path.basename(url.pathname)
    const ext = path.extname(fileName).toLowerCase()
    const contentType = ext === '.png' ? 'image/png' : ext === '.webp' ? 'image/webp' : 'image/jpeg'
    return sendFile(req, res, path.join(avatarDir, fileName), contentType)
  }

  if (req.method === 'POST' && url.pathname === '/api/pay/wechat/notify') {
    let rawBody = ''
    try {
      rawBody = await readRawBody(req)
      await verifyWechatPayNotify(req, rawBody)
      const body = JSON.parse(rawBody)
      const trade = decryptWechatPayResource(body.resource)
      applyPaidOrder(db, trade)
      await writeDb(db)
      return sendWechatPayNotify(res, true)
    } catch (error) {
      console.error('wechat pay notify failed', error)
      await recordNotifyFailure(db, 'pay', error, rawBody)
      return sendWechatPayNotify(res, false, error.message)
    }
  }

  if (req.method === 'POST' && url.pathname === '/api/pay/wechat/refund-notify') {
    let rawBody = ''
    try {
      rawBody = await readRawBody(req)
      await verifyWechatPayNotify(req, rawBody)
      const body = JSON.parse(rawBody)
      const refundTrade = decryptWechatPayResource(body.resource)
      applyRefundNotify(db, refundTrade)
      await writeDb(db)
      return sendWechatPayNotify(res, true)
    } catch (error) {
      console.error('wechat refund notify failed', error)
      await recordNotifyFailure(db, 'refund', error, rawBody)
      return sendWechatPayNotify(res, false, error.message)
    }
  }

  if (req.method === 'POST' && url.pathname === '/api/auth/wechat-login') {
    if (!WECHAT_APP_SECRET) return sendError(res, 503, '服务端未配置 WECHAT_APP_SECRET')
    const body = await readBody(req)
    if (!body.code) return sendError(res, 400, '缺少微信登录 code')
    let session
    try {
      session = await requestWechatSession(body.code)
    } catch (error) {
      return sendError(res, 400, error.message || '微信登录失败')
    }
    const user = upsertWechatUser(db, session)
    addOperationLog(db, 'miniapp', 'wechat_login', 'user', user.id, '用户微信登录')
    await writeDb(db)
    return send(res, 200, {
      ok: true,
      data: {
        token: createUserToken(user),
        user: {
          id: user.id,
          nickName: user.nickName,
          avatarUrl: user.avatarUrl
        }
      }
    })
  }

  if (req.method === 'GET' && url.pathname === '/api/users/me') {
    const tokenUser = requireUser(req, res)
    if (!tokenUser) return true
    const user = db.users.find(item => item.id === tokenUser.id)
    if (!user) return sendError(res, 404, '用户不存在')
    return send(res, 200, {
      ok: true,
      data: {
        id: user.id,
        nickName: user.nickName || '',
        avatarUrl: user.avatarUrl || '',
        phoneMasked: user.phoneNumber ? `${String(user.phoneNumber).slice(0, 3)}****${String(user.phoneNumber).slice(-4)}` : ''
      }
    })
  }

  if (req.method === 'PUT' && url.pathname === '/api/users/me') {
    const tokenUser = requireUser(req, res)
    if (!tokenUser) return true
    const body = await readBody(req)
    const user = db.users.find(item => item.id === tokenUser.id)
    if (!user) return sendError(res, 404, '用户不存在')
    user.nickName = String(body.nickName || user.nickName || '').slice(0, 50)
    user.avatarUrl = String(body.avatarUrl || user.avatarUrl || '').slice(0, 500)
    user.updatedAt = nowText()
    addOperationLog(db, 'miniapp', 'update_user_profile', 'user', user.id, '用户更新资料')
    await writeDb(db)
    return send(res, 200, { ok: true, data: { id: user.id, nickName: user.nickName, avatarUrl: user.avatarUrl } })
  }

  if (req.method === 'POST' && url.pathname === '/api/users/me/phone') {
    const tokenUser = requireUser(req, res)
    if (!tokenUser) return true
    if (!WECHAT_APP_SECRET) return sendError(res, 503, '服务端未配置 WECHAT_APP_SECRET')
    const body = await readBody(req)
    if (!body.code) return sendError(res, 400, '缺少手机号授权 code')
    const phoneInfo = await requestWechatPhoneNumber(body.code)
    const user = db.users.find(item => item.id === tokenUser.id)
    if (!user) return sendError(res, 404, '用户不存在')
    user.phoneNumber = phoneInfo.phoneNumber || phoneInfo.purePhoneNumber || ''
    user.countryCode = phoneInfo.countryCode || ''
    user.updatedAt = nowText()
    addOperationLog(db, 'miniapp', 'bind_phone', 'user', user.id, '用户绑定手机号')
    await writeDb(db)
    return send(res, 200, { ok: true, data: { phoneMasked: user.phoneNumber ? `${String(user.phoneNumber).slice(0, 3)}****${String(user.phoneNumber).slice(-4)}` : '' } })
  }

  if (req.method === 'POST' && url.pathname === '/api/users/me/avatar') {
    const tokenUser = requireUser(req, res)
    if (!tokenUser) return true
    const body = await readBody(req)
    const user = db.users.find(item => item.id === tokenUser.id)
    if (!user) return sendError(res, 404, '用户不存在')
    const mimeType = String(body.mimeType || 'image/jpeg').toLowerCase()
    const ext = mimeType.includes('png') ? 'png' : mimeType.includes('webp') ? 'webp' : 'jpg'
    if (!['jpg', 'png', 'webp'].includes(ext)) return sendError(res, 400, '头像格式仅支持 jpg/png/webp')
    const rawBase64 = String(body.dataBase64 || '').replace(/^data:image\/\w+;base64,/, '')
    if (!rawBase64) return sendError(res, 400, '缺少头像文件')
    const buffer = Buffer.from(rawBase64, 'base64')
    if (!buffer.length || buffer.length > 2 * 1024 * 1024) return sendError(res, 400, '头像文件大小需小于 2MB')
    fs.mkdirSync(avatarDir, { recursive: true })
    const fileName = `${user.id}-${Date.now()}.${ext}`
    fs.writeFileSync(path.join(avatarDir, fileName), buffer)
    user.avatarUrl = `/uploads/avatars/${fileName}`
    user.updatedAt = nowText()
    addOperationLog(db, 'miniapp', 'update_user_avatar', 'user', user.id, '用户更新头像')
    await writeDb(db)
    return send(res, 200, { ok: true, data: { id: user.id, avatarUrl: user.avatarUrl } })
  }

  if (req.method === 'GET' && url.pathname === '/api/products') {
    return send(res, 200, { ok: true, data: filterProducts(db, url).map(product => publicProduct(db, product)) })
  }

  const productMatch = matchPath(url.pathname, '/api/products/:id')
  if (req.method === 'GET' && productMatch) {
    const product = db.products.find(item => String(item.id) === productMatch.id)
    if (!product || product.status !== '上架') return sendError(res, 404, '商品不存在')
    return send(res, 200, { ok: true, data: publicProduct(db, product) })
  }

  if (req.method === 'GET' && url.pathname === '/api/product-filters') {
    return send(res, 200, { ok: true, data: buildFilterConfig(db) })
  }

  if (req.method === 'GET' && url.pathname === '/api/workers') {
    return send(res, 200, { ok: true, data: filterWorkers(db, url).map(publicWorker) })
  }

  const workerMatch = matchPath(url.pathname, '/api/workers/:id')
  if (req.method === 'GET' && workerMatch) {
    const worker = db.workers.find(item => item.id === workerMatch.id)
    return worker && isPublicWorker(worker) ? send(res, 200, { ok: true, data: publicWorker(worker) }) : sendError(res, 404, '护航人员不存在')
  }

  if (req.method === 'POST' && url.pathname === '/api/orders/preview') {
    const user = requireUser(req, res)
    if (!user) return true
    const body = await readBody(req)
    const result = buildOrderPreview(db, body)
    if (!result.ok) return sendError(res, result.statusCode || 400, result.message)
    return send(res, 200, { ok: true, data: result.preview })
  }

  if (req.method === 'POST' && url.pathname === '/api/orders') {
    const user = requireUser(req, res)
    if (!user) return true
    const body = await readBody(req)
    const previewResult = buildOrderPreview(db, body)
    if (!previewResult.ok) return sendError(res, previewResult.statusCode || 400, previewResult.message)
    if (!previewResult.preview.canPay) return sendError(res, 400, previewResult.preview.selectionNotice || '订单当前不可支付')
    const { product, selectedWorker, dispatchType, preview } = previewResult

    const order = {
      id: nextOrderId(db),
      userId: user.id,
      productId: product.id,
      productName: product.name,
      amount: preview.payAmount,
      status: '待支付',
      paymentStatus: '待支付',
      dispatchType,
      selectedWorkerId: selectedWorker ? selectedWorker.id : '',
      assignedWorkerId: '',
      contact: body.contact || {},
      pricing: preview,
      logs: [{ time: nowText(), text: '订单已创建，等待支付' }],
      createdAt: nowText(),
      paidAt: '',
      updatedAt: nowText()
    }
    db.orders.unshift(order)
    addOperationLog(db, 'miniapp', 'create_order', 'order', order.id, `用户创建订单 ${product.name}`)
    await writeDb(db)
    return send(res, 201, { ok: true, data: orderSnapshot(db, order) })
  }

  if (req.method === 'GET' && url.pathname === '/api/orders') {
    const user = requireUser(req, res)
    if (!user) return true
    return send(res, 200, { ok: true, data: publicOrders(db, url, user) })
  }

  const orderMatch = matchPath(url.pathname, '/api/orders/:id')
  if (req.method === 'GET' && orderMatch) {
    const user = requireUser(req, res)
    if (!user) return true
    const order = db.orders.find(item => item.id === orderMatch.id)
    if (order && order.userId !== user.id) return sendError(res, 403, '无权查看该订单')
    return order ? send(res, 200, { ok: true, data: orderSnapshot(db, order) }) : sendError(res, 404, '订单不存在')
  }

  const statusMatch = matchPath(url.pathname, '/api/orders/:id/status')
  if (req.method === 'POST' && statusMatch) {
    const user = requireUser(req, res)
    if (!user) return true
    const body = await readBody(req)
    const order = db.orders.find(item => item.id === statusMatch.id)
    if (!order) return sendError(res, 404, '订单不存在')
    if (order.userId !== user.id) return sendError(res, 403, '无权操作该订单')
    const allowedUserActions = {
      '已完成': '用户确认完成，订单已结束',
      '售后中': '用户发起售后申请',
      '已取消': '用户取消订单'
    }
    if (!allowedUserActions[body.status]) return sendError(res, 400, '该状态不支持用户端操作')
    if (body.status === '已取消' && order.status !== '待支付') return sendError(res, 400, '仅待支付订单可由用户取消')
    if (body.status === '已完成' && order.status !== '待确认') return sendError(res, 400, '仅待确认订单可确认完成')
    if (!canTransitionOrder(order, body.status)) return sendError(res, 400, '订单状态流转不合法')
    order.status = body.status
    order.logs.unshift({ time: nowText(), text: body.note || allowedUserActions[body.status] })
    order.updatedAt = nowText()
    addOperationLog(db, 'miniapp', 'update_order_status', 'order', order.id, `用户端更新状态为 ${body.status}`)
    await writeDb(db)
    return send(res, 200, { ok: true, data: orderSnapshot(db, order) })
  }

  const paymentMatch = matchPath(url.pathname, '/api/orders/:id/payment')
  if (req.method === 'POST' && paymentMatch) {
    const user = requireUser(req, res)
    if (!user) return true
    const order = db.orders.find(item => item.id === paymentMatch.id)
    if (!order) return sendError(res, 404, '订单不存在')
    if (order.userId !== user.id) return sendError(res, 403, '无权支付该订单')
    if (order.paymentStatus !== '待支付') return sendError(res, 400, '订单当前不可支付')
    const missing = assertWechatPayConfig()
    if (missing.length) return sendError(res, 503, `微信支付未配置：${missing.join('、')}`)
    if (!Array.isArray(db.payments)) db.payments = []
    let payment = db.payments.find(item => item.orderId === order.id && item.status === '待支付')
    if (payment) {
      const existingPrepayId = parsePrepayId(payment.prepayPackage)
      if (existingPrepayId && Number(payment.amount) === Number(order.amount)) {
        payment.updatedAt = nowText()
        addOperationLog(db, 'miniapp', 'reuse_payment', 'order', order.id, '用户重复拉起微信支付，复用待支付预支付单')
        await writeDb(db)
        return send(res, 200, { ok: true, data: buildClientPaymentParams(existingPrepayId) })
      }
    }
    const paymentParams = await createWechatPrepay(order, user)
    if (!payment) {
      payment = {
        id: `PAY${Date.now()}`,
        orderId: order.id,
        channel: 'wechat_jsapi',
        amount: order.amount,
        status: '待支付',
        transactionId: '',
        prepayPackage: paymentParams.package,
        createdAt: nowText(),
        paidAt: ''
      }
      db.payments.unshift(payment)
    } else {
      payment.prepayPackage = paymentParams.package
      payment.amount = order.amount
      payment.updatedAt = nowText()
    }
    addOperationLog(db, 'miniapp', 'create_payment', 'order', order.id, '用户拉起微信支付')
    await writeDb(db)
    return send(res, 200, { ok: true, data: paymentParams })
  }

  const paymentSyncMatch = matchPath(url.pathname, '/api/orders/:id/payment/sync')
  if (req.method === 'POST' && paymentSyncMatch) {
    const user = requireUser(req, res)
    if (!user) return true
    const order = db.orders.find(item => item.id === paymentSyncMatch.id)
    if (!order) return sendError(res, 404, '订单不存在')
    if (order.userId !== user.id) return sendError(res, 403, '无权同步该订单')
    if (order.paymentStatus === '已支付') return send(res, 200, { ok: true, data: orderSnapshot(db, order) })
    const missing = assertWechatPayConfig()
    if (missing.length) return sendError(res, 503, `微信支付未配置：${missing.join('、')}`)
    const trade = await queryWechatOrder(order.id)
    if (trade.trade_state === 'SUCCESS') {
      applyPaidOrder(db, trade)
      await writeDb(db)
      const syncedOrder = db.orders.find(item => item.id === order.id) || order
      return send(res, 200, { ok: true, data: orderSnapshot(db, syncedOrder) })
    }
    addOperationLog(db, 'miniapp', 'sync_payment_pending', 'order', order.id, `微信查单状态：${trade.trade_state || '-'}`)
    await writeDb(db)
    return send(res, 200, { ok: true, data: orderSnapshot(db, order) })
  }

  return false
}

async function handleAdmin(req, res, url) {
  const db = await readDb()

  if (req.method === 'POST' && url.pathname === '/api/admin/login') {
    const body = await readBody(req)
    const user = db.adminUsers.find(item => item.username === body.username && item.enabled)
    if (!user || !verifyAdminPassword(user, body.password)) return sendError(res, 401, '账号或密码错误')
    if (!user.passwordHash || user.password) {
      migrateAdminPassword(user, body.password)
      addOperationLog(db, user.username, 'migrate_admin_password', 'admin_user', user.id, '后台账号密码已迁移为哈希存储')
      await writeDb(db)
    }
    const token = createAdminToken(user)
    return send(res, 200, {
      ok: true,
      data: {
        token,
        user: { username: user.username, role: user.role, permissions: getRolePermissions(user.role) }
      }
    })
  }

  if (!url.pathname.startsWith('/api/admin/')) return false

  const admin = requireAdmin(req, res)
  if (!admin) return true

  if (req.method === 'GET' && url.pathname === '/api/admin/me') {
    return send(res, 200, { ok: true, data: { username: admin.username, role: admin.role, permissions: getRolePermissions(admin.role) } })
  }

  if (req.method === 'POST' && url.pathname === '/api/admin/password') {
    const body = await readBody(req)
    const user = db.adminUsers.find(item => item.id === admin.id && item.enabled)
    if (!user) return sendError(res, 404, '管理员不存在')
    if (!verifyAdminPassword(user, body.currentPassword)) return sendError(res, 400, '当前密码错误')
    if (!body.newPassword || String(body.newPassword).length < 10) return sendError(res, 400, '新密码至少 10 位')
    migrateAdminPassword(user, body.newPassword)
    addOperationLog(db, admin.username, 'change_admin_password', 'admin_user', user.id, '后台管理员修改密码')
    await writeDb(db)
    return send(res, 200, { ok: true, data: { changed: true } })
  }

  if (req.method === 'GET' && url.pathname === '/api/admin/admin-users') {
    if (!requirePermission(admin, res, 'admins:write')) return true
    return send(res, 200, { ok: true, data: db.adminUsers.map(publicAdminUser) })
  }

  if (req.method === 'POST' && url.pathname === '/api/admin/admin-users') {
    if (!requirePermission(admin, res, 'admins:write')) return true
    const body = await readBody(req)
    const username = String(body.username || '').trim()
    const role = String(body.role || '').trim()
    const password = String(body.password || '')
    if (!username) return sendError(res, 400, '缺少管理员账号')
    if (!rolePermissions[role]) return sendError(res, 400, '角色不合法')
    if (password.length < 10) return sendError(res, 400, '密码至少 10 位')
    if (db.adminUsers.some(item => item.username === username)) return sendError(res, 400, '管理员账号已存在')
    const user = {
      id: `admin_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`,
      username,
      role,
      enabled: body.enabled !== false,
      passwordHash: hashPassword(password),
      createdAt: nowText(),
      updatedAt: nowText()
    }
    db.adminUsers.unshift(user)
    addOperationLog(db, admin.username, 'create_admin_user', 'admin_user', user.id, `创建后台账号 ${username}`)
    await writeDb(db)
    return send(res, 201, { ok: true, data: publicAdminUser(user) })
  }

  const adminUserMatch = matchPath(url.pathname, '/api/admin/admin-users/:id')
  if (req.method === 'PUT' && adminUserMatch) {
    if (!requirePermission(admin, res, 'admins:write')) return true
    const body = await readBody(req)
    const user = db.adminUsers.find(item => item.id === adminUserMatch.id)
    if (!user) return sendError(res, 404, '管理员不存在')
    if (body.role && !rolePermissions[body.role]) return sendError(res, 400, '角色不合法')
    if (body.role) user.role = body.role
    if (typeof body.enabled === 'boolean') {
      if (user.id === admin.id && body.enabled === false) return sendError(res, 400, '不能停用当前登录账号')
      user.enabled = body.enabled
    }
    if (body.password) {
      if (String(body.password).length < 10) return sendError(res, 400, '密码至少 10 位')
      user.passwordHash = hashPassword(body.password)
      delete user.password
    }
    user.updatedAt = nowText()
    addOperationLog(db, admin.username, 'update_admin_user', 'admin_user', user.id, `更新后台账号 ${user.username}`)
    await writeDb(db)
    return send(res, 200, { ok: true, data: publicAdminUser(user) })
  }

  if (req.method === 'GET' && url.pathname === '/api/admin/summary') {
    if (!requirePermission(admin, res, 'dashboard:read')) return true
    const paidOrders = db.orders.filter(order => order.paymentStatus === '已支付')
    const revenue = paidOrders.reduce((sum, order) => sum + Number(order.amount || 0), 0)
    return send(res, 200, {
      ok: true,
      data: {
        revenue,
        orderCount: db.orders.length,
        pendingDispatch: db.orders.filter(order => ['待派单', '派单中'].includes(order.status)).length,
        afterSale: db.orders.filter(order => order.status === '售后中').length,
        workerOnline: db.workers.filter(worker => worker.status === '可接单').length
      }
    })
  }

  if (req.method === 'GET' && url.pathname === '/api/admin/monitoring') {
    if (!requirePermission(admin, res, 'dashboard:read')) return true
    return send(res, 200, { ok: true, data: await buildMonitoringSnapshot(db) })
  }

  if (req.method === 'GET' && url.pathname === '/api/admin/products') {
    if (!requirePermission(admin, res, 'products:read')) return true
    return send(res, 200, { ok: true, data: db.products })
  }

  if (req.method === 'POST' && url.pathname === '/api/admin/products') {
    if (!requirePermission(admin, res, 'products:write')) return true
    const body = await readBody(req)
    const name = String(body.name || '').trim()
    if (!name) return sendError(res, 400, '商品名称不能为空')
    const product = {
      id: body.id || Date.now(),
      name,
      desc: body.desc || body.serviceScope || '',
      price: Number(body.price || 0),
      sales: body.sales || '0',
      type: body.type || '护航',
      platform: body.platform || '端游',
      mode: body.mode || '烽火地带',
      tags: Array.isArray(body.tags) ? body.tags : [body.platform || '端游', body.type || '护航'].filter(Boolean),
      image: body.image || '/images/slices/product-stage.png',
      status: body.status || '下架',
      serviceScope: body.serviceScope || '',
      requirement: body.requirement || '',
      riskRule: body.riskRule || '',
      refundRule: body.refundRule || '',
      afterSaleRule: body.afterSaleRule || '',
      allowWorkerSelection: body.allowWorkerSelection !== false,
      createdAt: nowText(),
      updatedAt: nowText()
    }
    db.products.unshift(product)
    addOperationLog(db, admin.username, 'create_product', 'product', String(product.id), `创建商品 ${name}`)
    await writeDb(db)
    return send(res, 201, { ok: true, data: product })
  }

  if (req.method === 'PUT') {
    const productMatch = matchPath(url.pathname, '/api/admin/products/:id')
    if (productMatch) {
      if (!requirePermission(admin, res, 'products:write')) return true
      const body = await readBody(req)
      const index = db.products.findIndex(item => String(item.id) === productMatch.id)
      if (index < 0) return sendError(res, 404, '商品不存在')
      db.products[index] = { ...db.products[index], ...body, id: db.products[index].id, updatedAt: nowText() }
      addOperationLog(db, admin.username, 'update_product', 'product', productMatch.id, '更新商品信息')
      await writeDb(db)
      return send(res, 200, { ok: true, data: db.products[index] })
    }
  }

  if (req.method === 'GET' && url.pathname === '/api/admin/workers') {
    if (!requirePermission(admin, res, 'workers:read')) return true
    return send(res, 200, { ok: true, data: db.workers })
  }

  if (req.method === 'POST' && url.pathname === '/api/admin/workers') {
    if (!requirePermission(admin, res, 'workers:write')) return true
    const body = await readBody(req)
    const codeName = String(body.codeName || '').trim()
    if (!codeName) return sendError(res, 400, '打手代号不能为空')
    const worker = {
      id: body.id || `worker_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`,
      codeName,
      level: body.level || 'A级',
      status: body.status || '可预约',
      frontVisible: body.frontVisible !== false,
      canBeSelected: body.canBeSelected === true,
      platforms: Array.isArray(body.platforms) ? body.platforms : ['端游'],
      maps: Array.isArray(body.maps) ? body.maps : ['全地图'],
      serviceTypes: Array.isArray(body.serviceTypes) ? body.serviceTypes : ['护航'],
      difficulties: Array.isArray(body.difficulties) ? body.difficulties : ['普通'],
      tags: Array.isArray(body.tags) ? body.tags : [],
      intro: body.intro || '',
      bio: body.bio || body.intro || '',
      role: body.role || '',
      hourPrice: Number(body.hourPrice || 0),
      rating: body.rating || '5.0',
      servedCount: Number(body.servedCount || 0),
      internalRemark: body.internalRemark || '',
      createdAt: nowText(),
      updatedAt: nowText()
    }
    db.workers.unshift(worker)
    addOperationLog(db, admin.username, 'create_worker', 'worker', worker.id, `创建服务人员 ${codeName}`)
    await writeDb(db)
    return send(res, 201, { ok: true, data: worker })
  }

  if (req.method === 'PUT') {
    const workerMatch = matchPath(url.pathname, '/api/admin/workers/:id')
    if (workerMatch) {
      if (!requirePermission(admin, res, 'workers:write')) return true
      const body = await readBody(req)
      const index = db.workers.findIndex(item => item.id === workerMatch.id)
      if (index < 0) return sendError(res, 404, '服务人员不存在')
      db.workers[index] = { ...db.workers[index], ...body, id: db.workers[index].id, updatedAt: nowText() }
      addOperationLog(db, admin.username, 'update_worker', 'worker', workerMatch.id, '更新服务人员信息')
      await writeDb(db)
      return send(res, 200, { ok: true, data: db.workers[index] })
    }
  }

  if (req.method === 'GET' && url.pathname === '/api/admin/orders') {
    if (!requirePermission(admin, res, 'orders:read')) return true
    return send(res, 200, { ok: true, data: filterOrders(db, url).map(order => orderSnapshot(db, order)) })
  }

  const adminOrderMatch = matchPath(url.pathname, '/api/admin/orders/:id')
  if (req.method === 'GET' && adminOrderMatch) {
    if (!requirePermission(admin, res, 'orders:read')) return true
    const order = db.orders.find(item => item.id === adminOrderMatch.id)
    return order ? send(res, 200, { ok: true, data: orderDetailSnapshot(db, order) }) : sendError(res, 404, '订单不存在')
  }

  const noteMatch = matchPath(url.pathname, '/api/admin/orders/:id/notes')
  if (req.method === 'POST' && noteMatch) {
    if (!requirePermission(admin, res, 'orders:write')) return true
    const body = await readBody(req)
    const content = String(body.content || '').trim()
    if (!content) return sendError(res, 400, '备注内容不能为空')
    const order = db.orders.find(item => item.id === noteMatch.id)
    if (!order) return sendError(res, 404, '订单不存在')
    ensureOrderCollections(order)
    order.internalNotes.unshift({
      id: `NOTE${Date.now()}`,
      actor: admin.username,
      content,
      createdAt: nowText()
    })
    order.logs.unshift({ time: nowText(), text: `后台备注：${content}` })
    order.updatedAt = nowText()
    addOperationLog(db, admin.username, 'add_order_note', 'order', order.id, '新增订单内部备注')
    await writeDb(db)
    return send(res, 201, { ok: true, data: orderDetailSnapshot(db, order) })
  }

  const assignMatch = matchPath(url.pathname, '/api/admin/orders/:id/assign')
  if (req.method === 'POST' && assignMatch) {
    if (!requirePermission(admin, res, 'orders:write')) return true
    const body = await readBody(req)
    const order = db.orders.find(item => item.id === assignMatch.id)
    const worker = db.workers.find(item => item.id === body.workerId)
    if (!order) return sendError(res, 404, '订单不存在')
    if (!worker) return sendError(res, 404, '服务人员不存在')
    if (order.paymentStatus !== '已支付') return sendError(res, 400, '订单未支付，不能派单')
    if (!['待派单', '派单中', '已接单'].includes(order.status)) return sendError(res, 400, '当前订单状态不可派单')
    order.assignedWorkerId = worker.id
    order.status = '已接单'
    order.logs.unshift({ time: nowText(), text: `后台派单给 ${worker.codeName}` })
    order.updatedAt = nowText()
    addOperationLog(db, admin.username, 'assign_order', 'order', order.id, `派单给 ${worker.codeName}`)
    await writeDb(db)
    return send(res, 200, { ok: true, data: orderSnapshot(db, order) })
  }

  const statusMatch = matchPath(url.pathname, '/api/admin/orders/:id/status')
  if (req.method === 'POST' && statusMatch) {
    if (!requirePermission(admin, res, 'orders:write')) return true
    const body = await readBody(req)
    const order = db.orders.find(item => item.id === statusMatch.id)
    if (!order) return sendError(res, 404, '订单不存在')
    const allowed = ['待支付', '待派单', '派单中', '已接单', '服务中', '待确认', '已完成', '售后中', '已取消']
    if (!allowed.includes(body.status)) return sendError(res, 400, '订单状态不合法')
    if (!canTransitionOrder(order, body.status)) return sendError(res, 400, `订单不能从 ${order.status} 流转到 ${body.status}`)
    order.status = body.status
    order.logs.unshift({ time: nowText(), text: body.note || `后台更新状态为 ${body.status}` })
    order.updatedAt = nowText()
    addOperationLog(db, admin.username, 'update_order_status', 'order', order.id, `状态更新为 ${body.status}`)
    await writeDb(db)
    return send(res, 200, { ok: true, data: orderSnapshot(db, order) })
  }

  if (req.method === 'GET' && url.pathname === '/api/admin/payments') {
    if (!requirePermission(admin, res, 'payments:read')) return true
    return send(res, 200, { ok: true, data: db.payments })
  }

  const refundMatch = matchPath(url.pathname, '/api/admin/payments/:id/refund')
  if (req.method === 'POST' && refundMatch) {
    if (!requirePermission(admin, res, 'payments:write')) return true
    const payment = db.payments.find(item => item.id === refundMatch.id)
    if (!payment) return sendError(res, 404, '支付单不存在')
    const body = await readBody(req)

    const requestedAmount = body && body.amount !== undefined && body.amount !== null && body.amount !== ''
      ? Number(body.amount)
      : payment.amount
    const reason = String(body && body.reason ? body.reason : '').trim()

    if (!Number.isFinite(requestedAmount) || requestedAmount <= 0) {
      return sendError(res, 400, '退款金额必须大于 0')
    }
    const payableAmount = Number(payment.amount || 0)
    if (requestedAmount > payableAmount) {
      return sendError(res, 400, '退款金额不能大于支付金额')
    }
    if (payment.status === '已退款') return sendError(res, 409, '该支付单已完成退款')
    if (payment.status !== '已支付' && payment.status !== '退款中') {
      return sendError(res, 400, '当前支付状态不可发起退款')
    }
    if (payment.status === '退款中') {
      const existing = payment.refund || {}
      const alreadyAmount = Number(existing.amount || 0)
      if (alreadyAmount !== requestedAmount) {
        return sendError(res, 409, '该支付单正在处理退款中，请勿重复提交不同金额')
      }
      return send(res, 200, { ok: true, data: payment })
    }
    const missing = assertWechatRefundConfig()
    if (missing.length) return sendError(res, 503, `微信退款未配置：${missing.join('、')}`)
    if (!payment.transactionId) return sendError(res, 400, '支付单缺少微信交易号，不能发起官方退款')
    const wechatRefund = await createWechatRefund(payment, requestedAmount, reason)

    payment.status = '退款中'
    payment.refund = {
      status: wechatRefund.status === 'SUCCESS' ? '已完成' : '处理中',
      amount: requestedAmount,
      reason,
      outRefundNo: wechatRefund.outRefundNo,
      refundId: wechatRefund.refundId,
      wechatStatus: wechatRefund.status,
      requestedBy: admin.username,
      requestedAt: nowText(),
      timeline: []
    }
    addRefundTimeline(payment, 'request_refund', admin.username, `已向微信提交退款，金额 ${requestedAmount}，退款单号 ${wechatRefund.outRefundNo}`)
    payment.refundAt = nowText()
    if (wechatRefund.status === 'SUCCESS') {
      payment.refundedAt = nowText()
      payment.refund.completedBy = 'wechat_refund'
      payment.refund.completedAt = payment.refundedAt
    }
    payment.updatedAt = nowText()
    addOperationLog(
      db,
      admin.username,
      'request_refund',
      'payment',
      payment.id,
      `提交退款受理：金额 ${requestedAmount}`
    )
    await writeDb(db)
    return send(res, 200, { ok: true, data: payment })
  }

  const refundCompleteMatch = matchPath(url.pathname, '/api/admin/payments/:id/refund/complete')
  if (req.method === 'POST' && refundCompleteMatch) {
    if (!requirePermission(admin, res, 'payments:write')) return true
    const payment = db.payments.find(item => item.id === refundCompleteMatch.id)
    if (!payment) return sendError(res, 404, '支付单不存在')
    const body = await readBody(req)
    const note = String(body && body.note ? body.note : '').trim()
    if (payment.status !== '退款中') return sendError(res, 400, '仅退款中的支付单可确认完成')
    if (!payment.refund) return sendError(res, 400, '退款单据缺失')
    if (payment.refund.status === '已完成') {
      return sendError(res, 409, '该支付单退款已完成')
    }
    if (payment.refund.status === '已驳回') {
      return sendError(res, 409, '该支付单退款已驳回，不允许再次完成')
    }
    payment.status = '已退款'
    payment.refund = {
      ...(payment.refund || {}),
      status: '已完成',
      completedBy: admin.username,
      completedAt: nowText(),
      note
    }
    addRefundTimeline(payment, 'complete_refund', admin.username, `退款已完成，金额 ${Number(payment.refund.amount || 0)}，说明：${note || '-'}`)
    payment.refundedAt = nowText()
    payment.updatedAt = nowText()
    addOperationLog(
      db,
      admin.username,
      'complete_refund',
      'payment',
      payment.id,
      `退款已完成：金额 ${Number(payment.refund.amount || 0)}，经办人 ${admin.username}`
    )
    await writeDb(db)
    return send(res, 200, { ok: true, data: payment })
  }

  const refundRejectMatch = matchPath(url.pathname, '/api/admin/payments/:id/refund/reject')
  if (req.method === 'POST' && refundRejectMatch) {
    if (!requirePermission(admin, res, 'payments:write')) return true
    const payment = db.payments.find(item => item.id === refundRejectMatch.id)
    if (!payment) return sendError(res, 404, '支付单不存在')
    const body = await readBody(req)
    const reason = String(body && body.reason ? body.reason : '').trim()
    if (payment.status !== '退款中') return sendError(res, 400, '仅退款中的支付单可驳回')
    if (!payment.refund) return sendError(res, 400, '退款单据缺失')
    if (payment.refund && payment.refund.status === '已驳回') {
      return sendError(res, 409, '该退款申请已驳回')
    }
    payment.status = '已支付'
    payment.refund = {
      ...(payment.refund || {}),
      status: '已驳回',
      rejectedBy: admin.username,
      rejectedAt: nowText(),
      reason
    }
    addRefundTimeline(payment, 'reject_refund', admin.username, `退款驳回：${reason || '未填写原因'}`)
    payment.updatedAt = nowText()
    addOperationLog(
      db,
      admin.username,
      'reject_refund',
      'payment',
      payment.id,
      `退款申请驳回：${reason || '未填写原因'}`
    )
    await writeDb(db)
    return send(res, 200, { ok: true, data: payment })
  }

  if (req.method === 'GET' && url.pathname === '/api/admin/logs/options') {
    if (!requirePermission(admin, res, 'logs:read')) return true
    const query = Object.fromEntries(url.searchParams.entries())
    const logs = filterOperationLogs(db, query)
    const actionOptions = Array.from(new Set(logs.map(item => item.action).filter(Boolean))).sort()
    const targetTypeOptions = Array.from(new Set(logs.map(item => item.targetType).filter(Boolean))).sort()
    return send(res, 200, {
      ok: true,
      data: {
        actionOptions,
        targetTypeOptions
      }
    })
  }

  if (req.method === 'GET' && url.pathname === '/api/admin/logs') {
    if (!requirePermission(admin, res, 'logs:read')) return true
    const query = Object.fromEntries(url.searchParams.entries())
    const keyword = String(query.keyword || '').trim().toLowerCase()
    const action = String(query.action || '').trim()
    const targetType = String(query.targetType || '').trim()
    const fromAt = query.fromAt
    const toAt = query.toAt
    const limit = Number(query.limit || 100)
    const page = Number(query.page || 1)
    const defaultLimit = 100
    const pageSize = Number.isFinite(limit) && limit > 0 ? limit : defaultLimit
    const exportAll = String(query.all || '').toLowerCase() === 'true' || String(query.all || '') === '1'

    const maxLimit = exportAll ? 5000 : 500
    const normalizedLimit = Number.isFinite(pageSize) && pageSize > 0 ? Math.min(pageSize, maxLimit) : (exportAll ? maxLimit : defaultLimit)
    const logs = filterOperationLogs(db, {
      keyword,
      action,
      targetType,
      fromAt: fromAt,
      toAt: toAt
    })

    const normalizedPage = Number.isFinite(page) && page > 0 ? Math.floor(page) : 1
    const start = (normalizedPage - 1) * normalizedLimit
    const end = start + normalizedLimit
    return send(res, 200, {
      ok: true,
      data: logs.slice(start, end),
      meta: {
        page: normalizedPage,
        limit: normalizedLimit,
        total: logs.length
      }
    })
  }

  return false
}

async function router(req, res) {
  const url = parseUrl(req)
  if (req.method === 'OPTIONS') return send(req, res, 204, {})
  if (isRateLimited(req)) return send(req, res, 429, { ok: false, message: '请求过于频繁，请稍后再试' })
  if (url.pathname.startsWith('/admin')) return serveAdmin(req, res, url.pathname)

  try {
    const adminHandled = await handleAdmin(req, res, url)
    if (adminHandled !== false) return
    const publicHandled = await handlePublic(req, res, url)
    if (publicHandled !== false) return
    sendError(res, 404, '接口不存在')
  } catch (error) {
    sendError(res, 500, error.message || '系统异常')
  }
}

const envHost = process.env.HOST || ''
const hostCandidates = ['127.0.0.1', 'localhost', '0.0.0.0']
const hostList = envHost ? [envHost] : hostCandidates
let isStarting = true
const portCandidates = [port, port + 1]

function tryListen(listenPort, hostIndex = 0, portIndex = 0) {
  const host = hostList[hostIndex] || '127.0.0.1'
  const currentPort = portCandidates[portIndex] || (port + portIndex)
  if (!isStarting) return
  const server = http.createServer(router)

  server.once('error', error => {
    server.close()
    if (error.code === 'EADDRINUSE' && portIndex + 1 < portCandidates.length) {
      console.log(`端口 ${currentPort} 被占用，尝试 ${portCandidates[portIndex + 1]}`)
      tryListen(currentPort + 1, hostIndex, portIndex + 1)
      return
    }
    if (error.code === 'EPERM' && hostIndex + 1 < hostList.length) {
      console.log(`监听 ${host}:${currentPort} 受限，尝试 ${hostList[hostIndex + 1]}:${currentPort}`)
      tryListen(currentPort, hostIndex + 1, portIndex)
      return
    }
    if (!error || !error.code) {
      throw error
    }
    if (error.code === 'EPERM' || error.code === 'EACCES') {
      throw error
    }
    if (error.code === 'EADDRINUSE' && portIndex + 1 >= portCandidates.length && hostIndex + 1 < hostList.length) {
      console.log(`端口 ${currentPort} 与多个主机均冲突，尝试下一个 Host: ${hostList[hostIndex + 1]}`)
      tryListen(currentPort, hostIndex + 1, portIndex)
      return
    }
    throw error
  })

  server.listen(currentPort, host, () => {
    isStarting = false
    console.log(`Delta service API running at http://${host}:${currentPort}`)
    console.log(`Admin console running at http://${host}:${currentPort}/admin`)
  })
  return server
}

if (require.main === module && process.env.SUPPRESS_AUTOLISTEN !== '1') {
  assertProductionConfig()
  tryListen(port)
}

module.exports = { router, tryListen, createApp: () => http.createServer(router) }
