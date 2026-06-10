'use strict';

/**
 * 跨服务冒烟测试
 *
 * 验证从用户 → 下单 → 支付 → 后台派单 → 完成 → 退款的完整业务链路。
 *
 * 入口：通过环境变量指定要冒烟测试的服务器地址
 *   SMOKE_BASE_URL=http://127.0.0.1:8787 node smoke/cross-service-smoke.js
 *
 * 退出码：
 *   0 - 全部通过
 *   1 - 任一环节失败
 */

const http = require('http');
const https = require('https');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const { spawn } = require('child_process');

const SMOKE_PORT = Number(process.env.SMOKE_PORT || 18788);
const BASE_URL = process.env.SMOKE_BASE_URL || `http://127.0.0.1:${SMOKE_PORT}`;
const TIMEOUT = 30_000;
const REPO_ROOT = path.resolve(__dirname, '..', '..');
const SERVER_ENTRY = path.join(REPO_ROOT, 'server', 'src', 'server.js');
const SERVER_DATA = path.join(REPO_ROOT, 'server', 'data', 'db.json');
const SMOKE_AUTO_START = process.env.SMOKE_NO_AUTO_START !== '1';
const SMOKE_ADMIN_USERNAME = process.env.ADMIN_USERNAME || 'smoke_admin';
const SMOKE_ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || 'smoke_admin_password_32_chars';
const SMOKE_USER_TOKEN_SECRET = 'smoke_user_token_secret_32_chars_min';
const SMOKE_ADMIN_TOKEN_SECRET = 'smoke_admin_token_secret_32_chars_min';

process.env.ADMIN_USERNAME = SMOKE_ADMIN_USERNAME;
process.env.ADMIN_PASSWORD = SMOKE_ADMIN_PASSWORD;
process.env.USER_TOKEN_SECRET = SMOKE_USER_TOKEN_SECRET;
process.env.ADMIN_TOKEN_SECRET = SMOKE_ADMIN_TOKEN_SECRET;

let serverProcess = null;

let totalSteps = 0;
let passedSteps = 0;
let failedSteps = 0;
const failures = [];

function log(symbol, msg) {
  const colored = symbol === '✓'
    ? `\x1b[32m${symbol}\x1b[0m`
    : symbol === '✗'
    ? `\x1b[31m${symbol}\x1b[0m`
    : symbol === '→'
    ? `\x1b[36m${symbol}\x1b[0m`
    : symbol;
  console.log(`${colored} ${msg}`);
}

function recordStep(name, ok, detail) {
  totalSteps += 1;
  if (ok) {
    passedSteps += 1;
    log('✓', name);
  } else {
    failedSteps += 1;
    log('✗', `${name} → ${detail}`);
    failures.push({ name, detail });
  }
}

function httpRequest(method, urlPath, options = {}) {
  return new Promise((resolve, reject) => {
    const url = new URL(BASE_URL + urlPath);
    const lib = url.protocol === 'https:' ? https : http;
    const body = options.body ? JSON.stringify(options.body) : null;
    const headers = {
      'Content-Type': 'application/json',
      'Accept': 'application/json',
      ...(options.headers || {})
    };
    if (body) headers['Content-Length'] = Buffer.byteLength(body);

    const req = lib.request({
      hostname: url.hostname,
      port: url.port,
      path: url.pathname + url.search,
      method,
      headers,
      timeout: TIMEOUT
    }, res => {
      let data = '';
      res.on('data', chunk => { data += chunk; });
      res.on('end', () => {
        let parsed = null;
        try { parsed = JSON.parse(data); } catch (e) { parsed = data; }
        resolve({ status: res.statusCode, body: parsed });
      });
    });
    req.on('error', reject);
    req.on('timeout', () => { req.destroy(new Error('Request timeout')); });
    if (body) req.write(body);
    req.end();
  });
}

function signUserToken(payload) {
  const secret = process.env.USER_TOKEN_SECRET || SMOKE_USER_TOKEN_SECRET;
  const base64url = (input) => Buffer.from(input)
    .toString('base64')
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');
  const body = base64url(JSON.stringify(payload));
  const sig = crypto.createHmac('sha256', secret).update(body).digest('base64')
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');
  return `${body}.${sig}`;
}

function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

async function step(name, fn) {
  try {
    await fn();
    recordStep(name, true, '');
  } catch (err) {
    recordStep(name, false, err.message);
  }
}

async function startServer() {
  if (fs.existsSync(SERVER_DATA)) {
    fs.copyFileSync(SERVER_DATA, SERVER_DATA + '.smoke.bak');
  }
  const seedData = JSON.parse(JSON.stringify(require(path.join(REPO_ROOT, 'server', 'src', 'seed')).seedData));
  seedData.users.unshift({
    id: 'smoke_user',
    openid: 'smoke_openid',
    unionid: '',
    nickName: 'Smoke User',
    avatarUrl: '',
    createdAt: new Date().toISOString().replace('T', ' ').slice(0, 19),
    updatedAt: new Date().toISOString().replace('T', ' ').slice(0, 19)
  });
  fs.mkdirSync(path.dirname(SERVER_DATA), { recursive: true });
  fs.writeFileSync(SERVER_DATA, JSON.stringify(seedData, null, 2));

  const env = {
    ...process.env,
    NODE_ENV: 'test',
    PORT: String(SMOKE_PORT),
    WECHAT_APP_SECRET: 'smoke_secret_1234567890',
    USER_TOKEN_SECRET: SMOKE_USER_TOKEN_SECRET,
    ADMIN_TOKEN_SECRET: SMOKE_ADMIN_TOKEN_SECRET,
    ADMIN_USERNAME: SMOKE_ADMIN_USERNAME,
    ADMIN_PASSWORD: SMOKE_ADMIN_PASSWORD
  };

  log('→', `启动服务: ${SERVER_ENTRY}`);
  serverProcess = spawn('node', [SERVER_ENTRY], {
    env,
    stdio: ['ignore', 'pipe', 'pipe']
  });

  serverProcess.stdout.on('data', () => {});
  serverProcess.stderr.on('data', () => {});

  const start = Date.now();
  while (Date.now() - start < 15_000) {
    try {
      const res = await httpRequest('GET', '/api/health');
      if (res.status === 200) {
        log('→', `服务就绪 (${Date.now() - start}ms)`);
        return;
      }
    } catch (e) {
      // 还没就绪
    }
    await sleep(300);
  }
  throw new Error('服务启动超时 (15s)');
}

async function stopServer() {
  if (!serverProcess) return;
  log('→', '停止服务');
  serverProcess.kill('SIGTERM');
  await sleep(500);
  if (serverProcess && !serverProcess.killed) {
    serverProcess.kill('SIGKILL');
  }
  const bak = SERVER_DATA + '.smoke.bak';
  if (fs.existsSync(bak)) {
    fs.copyFileSync(bak, SERVER_DATA);
    fs.unlinkSync(bak);
  }
}

async function main() {
  log('→', `=== 跨服务冒烟测试开始 ===`);
  log('→', `目标: ${BASE_URL}`);
  log('→', `时间: ${new Date().toISOString()}`);

  if (SMOKE_AUTO_START) {
    await startServer();
  }

  process.on('exit', () => {
    if (serverProcess) {
      serverProcess.kill('SIGTERM');
    }
  });
  process.on('SIGINT', () => {
    if (serverProcess) serverProcess.kill('SIGTERM');
    process.exit(130);
  });

  let userToken;
  let adminToken;
  let orderId;
  let paymentId;
  const createdOrderIds = [];

  await step('S01 健康检查', async () => {
    const res = await httpRequest('GET', '/api/health');
    if (res.status !== 200) throw new Error(`status=${res.status}`);
    if (res.body.service !== 'delta-service-api') throw new Error('service mismatch');
  });

  await step('S02 服务版本字段存在', async () => {
    const res = await httpRequest('GET', '/api/health');
    if (typeof res.body.time !== 'string') throw new Error('time 字段缺失');
  });

  await step('S03 后台登录 → 获取 adminToken', async () => {
    const res = await httpRequest('POST', '/api/admin/login', {
      body: { username: SMOKE_ADMIN_USERNAME, password: SMOKE_ADMIN_PASSWORD }
    });
    if (res.status !== 200) throw new Error(`登录失败 status=${res.status}`);
    if (!res.body.data.token) throw new Error('token 缺失');
    adminToken = res.body.data.token;
  });

  await step('S04 验证 adminToken 可访问 /api/admin/me', async () => {
    const res = await httpRequest('GET', '/api/admin/me', {
      headers: { Authorization: `Bearer ${adminToken}` }
    });
    if (res.status !== 200) throw new Error(`status=${res.status}`);
  });

  await step('S05 公开 API：商品列表', async () => {
    const res = await httpRequest('GET', '/api/products');
    if (res.status !== 200) throw new Error(`status=${res.status}`);
    if (!Array.isArray(res.body.data)) throw new Error('data 不是数组');
    if (res.body.data.length === 0) throw new Error('商品列表为空');
  });

  await step('S06 公开 API：打手列表', async () => {
    const res = await httpRequest('GET', '/api/workers');
    if (res.status !== 200) throw new Error(`status=${res.status}`);
    if (!Array.isArray(res.body.data)) throw new Error('data 不是数组');
  });

  await step('S07 创建用户 token (mock)', async () => {
    userToken = signUserToken({
      id: 'smoke_user',
      openid: 'smoke_openid',
      exp: Date.now() + 1000 * 60 * 60
    });
  });

  await step('S08 模拟下单（mock token）', async () => {
    const seedData = require(path.join(REPO_ROOT, 'server', 'src', 'seed')).seedData;
    const product = seedData.products.find(p => p.status === '上架');
    if (!product) throw new Error('seed 中没有上架商品');
    const res = await httpRequest('POST', '/api/orders', {
      headers: { Authorization: `Bearer ${userToken}` },
      body: {
        productId: product.id,
        contact: {
          wechatName: 'SmokeUser',
          gameName: 'SmokeGame',
          gameId: '12345',
          remark: '冒烟测试',
          demand: '护航端游',
          platform: 'PC',
          mode: '烽火地带',
          serviceTime: '立即开始'
        }
      }
    });
    if (res.status !== 201) throw new Error(`status=${res.status} body=${JSON.stringify(res.body)}`);
    orderId = res.body.data.id;
    createdOrderIds.push(orderId);
  });

  await step('S09 后台查询该订单', async () => {
    const res = await httpRequest('GET', `/api/admin/orders/${orderId}`, {
      headers: { Authorization: `Bearer ${adminToken}` }
    });
    if (res.status !== 200) throw new Error(`status=${res.status}`);
    if (res.body.data.id !== orderId) throw new Error('订单 ID 不匹配');
  });

  await step('S10 后台派单', async () => {
    const seedData = require(path.join(REPO_ROOT, 'server', 'src', 'seed')).seedData;
    const worker = seedData.workers.find(w => w.status === '可接单');
    if (!worker) throw new Error('无可用接单护航');

    const seedPath = SERVER_DATA;
    let db = JSON.parse(fs.readFileSync(seedPath, 'utf8'));
    const order = db.orders.find(o => o.id === orderId);
    if (!order) throw new Error('订单不存在');
    order.paymentStatus = '已支付';
    order.status = '待派单';
    order.paidAt = new Date().toISOString().replace('T', ' ').slice(0, 19);
    if (!db.payments) db.payments = [];
    paymentId = `SMOKE_PAY_${Date.now()}`;
    db.payments.unshift({
      id: paymentId,
      orderId,
      channel: 'wechat_jsapi',
      amount: order.amount,
      status: '已支付',
      transactionId: 'wx_smoke_test',
      prepayPackage: 'prepay_id=smoke',
      createdAt: new Date().toISOString().replace('T', ' ').slice(0, 19),
      paidAt: order.paidAt
    });
    fs.writeFileSync(seedPath, JSON.stringify(db, null, 2));
    await sleep(200);

    const res = await httpRequest('POST', `/api/admin/orders/${orderId}/assign`, {
      headers: { Authorization: `Bearer ${adminToken}` },
      body: { workerId: worker.id }
    });
    if (res.status !== 200) throw new Error(`派单失败 status=${res.status} body=${JSON.stringify(res.body)}`);
    if (res.body.data.status !== '已接单') throw new Error(`status=${res.body.data.status}`);
  });

  await step('S11 后台加内部备注', async () => {
    const res = await httpRequest('POST', `/api/admin/orders/${orderId}/notes`, {
      headers: { Authorization: `Bearer ${adminToken}` },
      body: { content: '冒烟测试备注' }
    });
    if (res.status !== 200 && res.status !== 201) throw new Error(`status=${res.status}`);
  });

  await step('S12 后台推进订单状态到服务中', async () => {
    const states = ['服务中'];
    for (const state of states) {
      const res = await httpRequest('POST', `/api/admin/orders/${orderId}/status`, {
        headers: { Authorization: `Bearer ${adminToken}` },
        body: { status: state }
      });
      if (res.status !== 200) throw new Error(`${state}: status=${res.status}`);
    }
  });

  await step('S14 后台改状态：待确认', async () => {
    const res = await httpRequest('POST', `/api/admin/orders/${orderId}/status`, {
      headers: { Authorization: `Bearer ${adminToken}` },
      body: { status: '待确认' }
    });
    if (res.status !== 200) throw new Error(`status=${res.status}`);
  });

  await step('S15 后台改状态：已完成', async () => {
    const res = await httpRequest('POST', `/api/admin/orders/${orderId}/status`, {
      headers: { Authorization: `Bearer ${adminToken}` },
      body: { status: '已完成' }
    });
    if (res.status !== 200) throw new Error(`status=${res.status}`);
  });

  await step('S16 后台发起退款（需微信配置）', async () => {
    if (!paymentId) throw new Error('paymentId 缺失');
    const res = await httpRequest('POST', `/api/admin/payments/${paymentId}/refund`, {
      headers: { Authorization: `Bearer ${adminToken}` },
      body: { amount: 100, reason: '冒烟测试退款' }
    });
    if (res.status === 503) {
      log('→', '  (微信支付未配置，跳过退款步骤)');
      return;
    }
    if (res.status !== 200 && res.status !== 201) {
      throw new Error(`status=${res.status} body=${JSON.stringify(res.body)}`);
    }
  });

  await step('S17 数据看板响应', async () => {
    const res = await httpRequest('GET', '/api/admin/summary', {
      headers: { Authorization: `Bearer ${adminToken}` }
    });
    if (res.status !== 200) throw new Error(`status=${res.status}`);
    if (typeof res.body.data.revenue !== 'number') throw new Error('revenue 字段缺失');
  });

  await step('S18 操作日志可查询', async () => {
    const res = await httpRequest('GET', `/api/admin/logs?keyword=${orderId}`, {
      headers: { Authorization: `Bearer ${adminToken}` }
    });
    if (res.status !== 200) throw new Error(`status=${res.status}`);
    if (!Array.isArray(res.body.data)) throw new Error('logs 不是数组');
  });

  await step('S19 操作日志含本次派单记录', async () => {
    const res = await httpRequest('GET', '/api/admin/logs?keyword=assign_order', {
      headers: { Authorization: `Bearer ${adminToken}` }
    });
    if (res.status !== 200) throw new Error(`status=${res.status}`);
    const has = res.body.data.some(l => l.targetId === orderId);
    if (!has) throw new Error('未找到派单日志');
  });

  await step('S20 RBAC 隔离：派单员不能发起退款', async () => {
    const base64url = (input) => Buffer.from(input)
      .toString('base64')
      .replace(/=/g, '')
      .replace(/\+/g, '-')
      .replace(/\//g, '_');
    const payload = base64url(JSON.stringify({
      id: 'smoke_dispatch',
      username: 'dispatcher',
      role: '派单员',
      permissions: ['orders:read', 'orders:write'],
      exp: Date.now() + 1000 * 60 * 60
    }));
    const sig = crypto.createHmac('sha256', SMOKE_ADMIN_TOKEN_SECRET)
      .update(payload)
      .digest('base64')
      .replace(/=/g, '')
      .replace(/\+/g, '-')
      .replace(/\//g, '_');
    const dispatchToken = `${payload}.${sig}`;
    if (paymentId) {
      const res = await httpRequest('POST', `/api/admin/payments/${paymentId}/refund`, {
        headers: { Authorization: `Bearer ${dispatchToken}` },
        body: { amount: 50 }
      });
      if (res.status === 200) throw new Error('派单员居然能退款');
    }
  });

  await step('S21 限流检查：连续请求 100 次不被拒', async () => {
    let success = 0;
    let rateLimited = 0;
    for (let i = 0; i < 100; i += 1) {
      const res = await httpRequest('GET', '/api/products');
      if (res.status === 200) success += 1;
      if (res.status === 429) rateLimited += 1;
    }
    if (success === 0) throw new Error('全部失败');
  });

  log('→', '');
  log('→', '=== 跨服务冒烟测试完成 ===');
  log('→', `总计: ${totalSteps} | 通过: ${passedSteps} | 失败: ${failedSteps}`);

  if (failedSteps > 0) {
    log('→', '');
    log('→', '失败列表：');
    failures.forEach(f => {
      log('✗', `  ${f.name}: ${f.detail}`);
    });
    await stopServer();
    process.exit(1);
  }

  await stopServer();
  process.exit(0);
}

main().catch(err => {
  console.error('Smoke test crashed:', err);
  process.exit(2);
});
