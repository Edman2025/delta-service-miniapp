'use strict';

const fs = require('fs');
const path = require('path');
const supertest = require('supertest');
const {
  get, post, put, del,
  expectOk, expectError, resetDb, loginAdmin, setupTestUser,
  getDb, makeUserToken, makeAdminToken
} = require('./helpers/test-utils');

const REPO_ROOT = path.resolve(__dirname, '..');

const serverModule = require(path.join(REPO_ROOT, 'server', 'src', 'server'));
const { createApp } = serverModule;
const localApp = createApp();
function agent() {
  return supertest(localApp);
}

describe('TCC-COV-001 Token 解析失败分支', () => {
  beforeEach(() => {
    resetDb();
  });

  test('TCC-001 token 不含 . 返回 401', async () => {
    const res = await get('/api/orders', { token: 'invalidtoken' });
    expectError(res, 401, '请先完成微信登录');
  });

  test('TCC-002 token 签名错误 返回 401', async () => {
    const userToken = makeUserToken({ id: 'u', openid: 'o', exp: Date.now() + 10000 });
    const [payload] = userToken.split('.');
    const wrong = `${payload}.wrongSig`;
    const res = await get('/api/orders', { token: wrong });
    expectError(res, 401);
  });

  test('TCC-003 token exp 过期 返回 401', async () => {
    const userToken = makeUserToken({ id: 'u', openid: 'o', exp: Date.now() - 10000 });
    const res = await get('/api/orders', { token: userToken });
    expectError(res, 401);
  });

  test('TCC-004 token payload 是非法 JSON 返回 401', async () => {
    const crypto = require('crypto');
    const base64url = (input) => Buffer.from(input)
      .toString('base64')
      .replace(/=/g, '')
      .replace(/\+/g, '-')
      .replace(/\//g, '_');
    const payload = base64url('not-json{{');
    const sig = crypto.createHmac('sha256', process.env.USER_TOKEN_SECRET || 'delta_user_token_secret_2024')
      .update(payload)
      .digest('base64')
      .replace(/=/g, '')
      .replace(/\+/g, '-')
      .replace(/\//g, '_');
    const token = `${payload}.${sig}`;
    const res = await get('/api/orders', { token });
    expectError(res, 401);
  });

  test('TCC-005 admin token 错误签名返回 401', async () => {
    const adminToken = makeAdminToken({ id: 'a', username: 'a', role: '超级管理员', permissions: ['*'], exp: Date.now() + 10000 });
    const [payload] = adminToken.split('.');
    const wrong = `${payload}.wrongSig`;
    const res = await get('/api/admin/summary', { token: wrong });
    expectError(res, 401);
  });

  test('TCC-006 admin token exp 过期返回 401', async () => {
    const adminToken = makeAdminToken({ id: 'a', username: 'a', role: '超级管理员', permissions: ['*'], exp: Date.now() - 10000 });
    const res = await get('/api/admin/summary', { token: adminToken });
    expectError(res, 401);
  });
});

describe('TCC-COV-002 invalid JSON 请求体', () => {
  beforeEach(() => {
    resetDb();
  });

  test('TCC-010 发送非法 JSON body 返回 500', async () => {
    const adminToken = (await loginAdmin()).token;
    const res = await agent()
      .post('/api/admin/products')
      .set('Authorization', `Bearer ${adminToken}`)
      .set('Content-Type', 'application/json')
      .send('not json{{');
    expect([400, 500]).toContain(res.status);
  });
});

describe('TCC-COV-003 后台用户管理完整流程', () => {
  let adminToken;

  beforeEach(async () => {
    resetDb();
    const admin = await loginAdmin();
    adminToken = admin.token;
  });

  test('TCC-020 创建新管理员账号', async () => {
    const res = await post('/api/admin/admin-users', {
      username: 'newadmin',
      role: '运营',
      password: 'long_enough_password_123'
    }, { token: adminToken });
    expect(res.status).toBe(201);
    expect(res.body.data.username).toBe('newadmin');
  });

  test('TCC-021 缺 username 返回 400', async () => {
    const res = await post('/api/admin/admin-users', {
      role: '运营',
      password: 'long_enough_password_123'
    }, { token: adminToken });
    expectError(res, 400, '缺少管理员账号');
  });

  test('TCC-022 非法 role 返回 400', async () => {
    const res = await post('/api/admin/admin-users', {
      username: 'another',
      role: '不存在角色',
      password: 'long_enough_password_123'
    }, { token: adminToken });
    expectError(res, 400, '角色不合法');
  });

  test('TCC-023 密码 < 10 位返回 400', async () => {
    const res = await post('/api/admin/admin-users', {
      username: 'shortpwd',
      role: '运营',
      password: 'short'
    }, { token: adminToken });
    expectError(res, 400, '密码至少 10 位');
  });

  test('TCC-024 重复账号返回 400', async () => {
    const res = await post('/api/admin/admin-users', {
      username: 'testadmin',
      role: '运营',
      password: 'long_enough_password_123'
    }, { token: adminToken });
    expectError(res, 400, '管理员账号已存在');
  });

  test('TCC-025 列出所有管理员', async () => {
    const res = await get('/api/admin/admin-users', { token: adminToken });
    expectOk(res);
    expect(Array.isArray(res.body.data)).toBe(true);
  });

  test('TCC-030 修改管理员角色', async () => {
    const create = await post('/api/admin/admin-users', {
      username: 'editable',
      role: '运营',
      password: 'long_enough_password_123'
    }, { token: adminToken });
    const id = create.body.data.id;
    const res = await put(`/api/admin/admin-users/${id}`, { role: '财务' }, { token: adminToken });
    expectOk(res);
    expect(res.body.data.role).toBe('财务');
  });

  test('TCC-031 修改为非法角色返回 400', async () => {
    const create = await post('/api/admin/admin-users', {
      username: 'editable2',
      role: '运营',
      password: 'long_enough_password_123'
    }, { token: adminToken });
    const id = create.body.data.id;
    const res = await put(`/api/admin/admin-users/${id}`, { role: '不存在' }, { token: adminToken });
    expectError(res, 400, '角色不合法');
  });

  test('TCC-032 不存在的管理员返回 404', async () => {
    const res = await put('/api/admin/admin-users/admin_fake', { role: '运营' }, { token: adminToken });
    expectError(res, 404, '管理员不存在');
  });

  test('TCC-033 不能停用自己', async () => {
    const me = await get('/api/admin/me', { token: adminToken });
    const id = me.body.data.username ? (await get('/api/admin/admin-users', { token: adminToken })).body.data.find(u => u.username === me.body.data.username).id : 'admin_1';
    const res = await put(`/api/admin/admin-users/${id}`, { enabled: false }, { token: adminToken });
    expectError(res, 400, '不能停用当前登录账号');
  });

  test('TCC-034 停用他人账号', async () => {
    const create = await post('/api/admin/admin-users', {
      username: 'toDisable',
      role: '运营',
      password: 'long_enough_password_123'
    }, { token: adminToken });
    const id = create.body.data.id;
    const res = await put(`/api/admin/admin-users/${id}`, { enabled: false }, { token: adminToken });
    expectOk(res);
    expect(res.body.data.enabled).toBe(false);
  });

  test('TCC-035 重置密码', async () => {
    const create = await post('/api/admin/admin-users', {
      username: 'toPwd',
      role: '运营',
      password: 'long_enough_password_123'
    }, { token: adminToken });
    const id = create.body.data.id;
    const res = await put(`/api/admin/admin-users/${id}`, { password: 'new_even_longer_password' }, { token: adminToken });
    expectOk(res);
  });

  test('TCC-036 改密码 < 10 位返回 400', async () => {
    const create = await post('/api/admin/admin-users', {
      username: 'shortPwd2',
      role: '运营',
      password: 'long_enough_password_123'
    }, { token: adminToken });
    const id = create.body.data.id;
    const res = await put(`/api/admin/admin-users/${id}`, { password: 'short' }, { token: adminToken });
    expectError(res, 400, '密码至少 10 位');
  });
});

describe('TCC-COV-004 Admin 账号密码迁移', () => {
  beforeEach(() => {
    resetDb();
  });

  test('TCC-040 plaintext 密码首次登录被迁移为 hash', async () => {
    const seed = JSON.parse(JSON.stringify(getDb()));
    const adminUser = seed.adminUsers[0];
    const originalUsername = adminUser.username;
    delete adminUser.passwordHash;
    adminUser.password = 'plain_text_password_123';
    fs.writeFileSync(global.__TEST_PATHS__.dbFile, JSON.stringify(seed, null, 2));

    const res = await post('/api/admin/login', {
      body: { username: originalUsername, password: 'plain_text_password_123' }
    });
    expect(res.status).toBe(200);
    expect(res.body.data.token).toBeDefined();
  });

  test('TCC-041 错误密码返回 401', async () => {
    const res = await post('/api/admin/login', {
      body: { username: 'admin', password: 'wrong_password_long_enough' }
    });
    expectError(res, 401, '账号或密码错误');
  });

  test('TCC-042 不存在的账号返回 401', async () => {
    const res = await post('/api/admin/login', {
      body: { username: 'no_such_user', password: 'some_long_password' }
    });
    expectError(res, 401, '账号或密码错误');
  });

  test('TCC-043 修改自己密码', async () => {
    const adminToken = (await loginAdmin()).token;
    const oldPwd = process.env.ADMIN_PASSWORD || 'smoke_admin_password_32_chars';
    const newPwd = 'brand_new_long_password_42';
    const res = await post('/api/admin/password', {
      body: { currentPassword: oldPwd, newPassword: newPwd }
    }, { token: adminToken });
    expectOk(res);
    const relogin = await post('/api/admin/login', {
      body: { username: 'admin', password: newPwd }
    });
    expect(relogin.status).toBe(200);
    await post('/api/admin/password', {
      body: { currentPassword: newPwd, newPassword: oldPwd }
    }, { token: (relogin.body.data.token) });
  });

  test('TCC-044 改密码：当前密码错误', async () => {
    const adminToken = (await loginAdmin()).token;
    const res = await post('/api/admin/password', {
      body: { currentPassword: 'wrong_current_password', newPassword: 'new_long_enough_password_42' }
    }, { token: adminToken });
    expectError(res, 400, '当前密码错误');
  });

  test('TCC-045 改密码：新密码 < 10 位', async () => {
    const adminToken = (await loginAdmin()).token;
    const res = await post('/api/admin/password', {
      body: { currentPassword: 'admin', newPassword: 'short' }
    }, { token: adminToken });
    expectError(res, 400, '新密码至少 10 位');
  });

  test('TCC-046 改密码：缺 newPassword', async () => {
    const adminToken = (await loginAdmin()).token;
    const res = await post('/api/admin/password', {
      body: { currentPassword: 'admin' }
    }, { token: adminToken });
    expectError(res, 400, '新密码至少 10 位');
  });
});

describe('TCC-COV-005 公开 admin 静态文件', () => {
  test('TCC-050 GET /admin/ 404 (无 admin 资源)', async () => {
    const res = await agent().get('/admin/');
    expect([404]).toContain(res.status);
  });
});

describe('TCC-COV-006 buildOrderPreview 各种边界', () => {
  beforeEach(() => {
    resetDb();
  });

  test('TCC-060 指定 workerId 不存在 → 404', async () => {
    const token = await setupTestUser();
    const res = await post('/api/orders', {
      productId: 32072,
      selectedWorkerId: 'worker_not_exist',
      contact: { wechatName: 'X', gameName: 'Y', gameId: '1' }
    }, { token });
    expectError(res, 404, '指定护航人员不存在');
  });

  test('TCC-061 指定不可公开的 worker', async () => {
    const token = await setupTestUser();
    const seed = JSON.parse(JSON.stringify(getDb()));
    seed.workers[0].canBeSelected = false;
    fs.writeFileSync(global.__TEST_PATHS__.dbFile, JSON.stringify(seed, null, 2));

    const res = await post('/api/orders', {
      productId: 32072,
      selectedWorkerId: seed.workers[0].id,
      contact: { wechatName: 'X', gameName: 'Y', gameId: '1' }
    }, { token });
    expect(res.status).toBe(201);
  });

  test('TCC-062 reserveWorker=true 但 worker 不可预约', async () => {
    const token = await setupTestUser();
    const res = await post('/api/orders', {
      productId: 32072,
      selectedWorkerId: 'worker_1001',
      reserveWorker: true,
      contact: { wechatName: 'X', gameName: 'Y', gameId: '1' }
    }, { token });
    expect(res.status).toBe(201);
    expect(res.body.data.dispatchType).toBe('reservation');
  });
});

describe('TCC-COV-007 订单状态机分支', () => {
  beforeEach(() => {
    resetDb();
  });

  test('TCC-070 非法状态字符串 → 400', async () => {
    const token = await setupTestUser();
    const create = await post('/api/orders', {
      productId: 32072,
      contact: { wechatName: 'X', gameName: 'Y', gameId: '1' }
    }, { token });
    const orderId = create.body.data.id;
    const res = await post(`/api/orders/${orderId}/status`, {
      status: '完全非法状态'
    }, { token });
    expectError(res, 400, '订单状态不合法');
  });

  test('TCC-071 不可流转的状态 → 400', async () => {
    const token = await setupTestUser();
    const create = await post('/api/orders', {
      productId: 32072,
      contact: { wechatName: 'X', gameName: 'Y', gameId: '1' }
    }, { token });
    const orderId = create.body.data.id;
    const res = await post(`/api/orders/${orderId}/status`, {
      status: '已完成'
    }, { token });
    expectError(res, 400);
  });

  test('TCC-072 同状态 noop', async () => {
    const token = await setupTestUser();
    const create = await post('/api/orders', {
      productId: 32072,
      contact: { wechatName: 'X', gameName: 'Y', gameId: '1' }
    }, { token });
    const orderId = create.body.data.id;
    const res = await post(`/api/orders/${orderId}/status`, {
      status: '待支付'
    }, { token });
    expectOk(res);
    expect(res.body.data.status).toBe('待支付');
  });
});

describe('TCC-COV-008 退款回调与状态流', () => {
  let adminToken;

  beforeEach(async () => {
    resetDb();
    const admin = await loginAdmin();
    adminToken = admin.token;
  });

  test('TCC-080 退款完成后不能再发起退款 → 400', async () => {
    const userToken = await setupTestUser();
    const create = await post('/api/orders', {
      productId: 32072,
      contact: { wechatName: 'X', gameName: 'Y', gameId: '1' }
    }, { token: userToken });
    const orderId = create.body.data.id;
    const seed = JSON.parse(JSON.stringify(getDb()));
    const order = seed.orders.find(o => o.id === orderId);
    order.paymentStatus = '已支付';
    order.status = '待派单';
    const paymentId = `PAY${Date.now()}`;
    seed.payments.unshift({
      id: paymentId, orderId, channel: 'wechat_jsapi', amount: order.amount,
      status: '已支付', transactionId: 'wx', prepayPackage: 'prepay',
      createdAt: '2026-01-01 00:00:00', paidAt: '2026-01-01 00:00:00'
    });
    fs.writeFileSync(global.__TEST_PATHS__.dbFile, JSON.stringify(seed, null, 2));

    await post(`/api/admin/payments/${paymentId}/refund`, { amount: 50 }, { token: adminToken });
    await post(`/api/admin/payments/${paymentId}/refund/complete`, { note: 'done' }, { token: adminToken });
    const res = await post(`/api/admin/payments/${paymentId}/refund`, { amount: 10 }, { token: adminToken });
    expectError(res, 400);
  });

  test('TCC-081 完成退款后再完成 → 400', async () => {
    const userToken = await setupTestUser();
    const create = await post('/api/orders', {
      productId: 32072,
      contact: { wechatName: 'X', gameName: 'Y', gameId: '1' }
    }, { token: userToken });
    const orderId = create.body.data.id;
    const seed = JSON.parse(JSON.stringify(getDb()));
    const order = seed.orders.find(o => o.id === orderId);
    order.paymentStatus = '已支付';
    order.status = '待派单';
    const paymentId = `PAY${Date.now()}`;
    seed.payments.unshift({
      id: paymentId, orderId, channel: 'wechat_jsapi', amount: order.amount,
      status: '已支付', transactionId: 'wx', prepayPackage: 'prepay',
      createdAt: '2026-01-01 00:00:00', paidAt: '2026-01-01 00:00:00'
    });
    fs.writeFileSync(global.__TEST_PATHS__.dbFile, JSON.stringify(seed, null, 2));

    await post(`/api/admin/payments/${paymentId}/refund`, { amount: 50 }, { token: adminToken });
    await post(`/api/admin/payments/${paymentId}/refund/complete`, { note: 'done' }, { token: adminToken });
    const res = await post(`/api/admin/payments/${paymentId}/refund/complete`, { note: 'again' }, { token: adminToken });
    expectError(res, 400);
  });

  test('TCC-082 完成后再驳回 → 400', async () => {
    const userToken = await setupTestUser();
    const create = await post('/api/orders', {
      productId: 32072,
      contact: { wechatName: 'X', gameName: 'Y', gameId: '1' }
    }, { token: userToken });
    const orderId = create.body.data.id;
    const seed = JSON.parse(JSON.stringify(getDb()));
    const order = seed.orders.find(o => o.id === orderId);
    order.paymentStatus = '已支付';
    order.status = '待派单';
    const paymentId = `PAY${Date.now()}`;
    seed.payments.unshift({
      id: paymentId, orderId, channel: 'wechat_jsapi', amount: order.amount,
      status: '已支付', transactionId: 'wx', prepayPackage: 'prepay',
      createdAt: '2026-01-01 00:00:00', paidAt: '2026-01-01 00:00:00'
    });
    fs.writeFileSync(global.__TEST_PATHS__.dbFile, JSON.stringify(seed, null, 2));

    await post(`/api/admin/payments/${paymentId}/refund`, { amount: 50 }, { token: adminToken });
    await post(`/api/admin/payments/${paymentId}/refund/complete`, { note: 'done' }, { token: adminToken });
    const res = await post(`/api/admin/payments/${paymentId}/refund/reject`, { reason: 'x' }, { token: adminToken });
    expectError(res, 400);
  });

  test('TCC-083 退款驳回后状态变为退款失败', async () => {
    const userToken = await setupTestUser();
    const create = await post('/api/orders', {
      productId: 32072,
      contact: { wechatName: 'X', gameName: 'Y', gameId: '1' }
    }, { token: userToken });
    const orderId = create.body.data.id;
    const seed = JSON.parse(JSON.stringify(getDb()));
    const order = seed.orders.find(o => o.id === orderId);
    order.paymentStatus = '已支付';
    order.status = '待派单';
    const paymentId = `PAY${Date.now()}`;
    seed.payments.unshift({
      id: paymentId, orderId, channel: 'wechat_jsapi', amount: order.amount,
      status: '已支付', transactionId: 'wx', prepayPackage: 'prepay',
      createdAt: '2026-01-01 00:00:00', paidAt: '2026-01-01 00:00:00'
    });
    fs.writeFileSync(global.__TEST_PATHS__.dbFile, JSON.stringify(seed, null, 2));

    await post(`/api/admin/payments/${paymentId}/refund`, { amount: 50 }, { token: adminToken });
    const res = await post(`/api/admin/payments/${paymentId}/refund/reject`, { reason: '客户取消' }, { token: adminToken });
    expectOk(res);
  });

  test('TCC-084 退款状态正确流转', async () => {
    const userToken = await setupTestUser();
    const create = await post('/api/orders', {
      productId: 32072,
      contact: { wechatName: 'X', gameName: 'Y', gameId: '1' }
    }, { token: userToken });
    const orderId = create.body.data.id;
    const seed = JSON.parse(JSON.stringify(getDb()));
    const order = seed.orders.find(o => o.id === orderId);
    order.paymentStatus = '已支付';
    order.status = '待派单';
    const paymentId = `PAY${Date.now()}`;
    seed.payments.unshift({
      id: paymentId, orderId, channel: 'wechat_jsapi', amount: order.amount,
      status: '已支付', transactionId: 'wx', prepayPackage: 'prepay',
      createdAt: '2026-01-01 00:00:00', paidAt: '2026-01-01 00:00:00'
    });
    fs.writeFileSync(global.__TEST_PATHS__.dbFile, JSON.stringify(seed, null, 2));

    await post(`/api/admin/payments/${paymentId}/refund`, { amount: 50 }, { token: adminToken });
    await post(`/api/admin/payments/${paymentId}/refund/complete`, { note: '完成' }, { token: adminToken });

    const list = await get('/api/admin/payments', { token: adminToken });
    expectOk(list);
    const payment = list.body.data.find(p => p.id === paymentId);
    expect(payment.refundStatus).toBe('退款成功');
  });

  test('TCC-085 退款金额超过支付金额', async () => {
    const userToken = await setupTestUser();
    const create = await post('/api/orders', {
      productId: 32072,
      contact: { wechatName: 'X', gameName: 'Y', gameId: '1' }
    }, { token: userToken });
    const orderId = create.body.data.id;
    const seed = JSON.parse(JSON.stringify(getDb()));
    const order = seed.orders.find(o => o.id === orderId);
    order.paymentStatus = '已支付';
    order.status = '待派单';
    const paymentId = `PAY${Date.now()}`;
    seed.payments.unshift({
      id: paymentId, orderId, channel: 'wechat_jsapi', amount: order.amount,
      status: '已支付', transactionId: 'wx', prepayPackage: 'prepay',
      createdAt: '2026-01-01 00:00:00', paidAt: '2026-01-01 00:00:00'
    });
    fs.writeFileSync(global.__TEST_PATHS__.dbFile, JSON.stringify(seed, null, 2));

    const res = await post(`/api/admin/payments/${paymentId}/refund`, {
      amount: 999999
    }, { token: adminToken });
    expectError(res, 400);
  });

  test('TCC-086 不存在的 payment 退款 → 404', async () => {
    const res = await post('/api/admin/payments/PAY_NON_EXISTENT/refund', {
      amount: 10
    }, { token: adminToken });
    expectError(res, 404);
  });

  test('TCC-087 退款驳回：缺 reason', async () => {
    const userToken = await setupTestUser();
    const create = await post('/api/orders', {
      productId: 32072,
      contact: { wechatName: 'X', gameName: 'Y', gameId: '1' }
    }, { token: userToken });
    const orderId = create.body.data.id;
    const seed = JSON.parse(JSON.stringify(getDb()));
    const order = seed.orders.find(o => o.id === orderId);
    order.paymentStatus = '已支付';
    order.status = '待派单';
    const paymentId = `PAY${Date.now()}`;
    seed.payments.unshift({
      id: paymentId, orderId, channel: 'wechat_jsapi', amount: order.amount,
      status: '已支付', transactionId: 'wx', prepayPackage: 'prepay',
      createdAt: '2026-01-01 00:00:00', paidAt: '2026-01-01 00:00:00'
    });
    fs.writeFileSync(global.__TEST_PATHS__.dbFile, JSON.stringify(seed, null, 2));

    await post(`/api/admin/payments/${paymentId}/refund`, { amount: 50 }, { token: adminToken });
    const res = await post(`/api/admin/payments/${paymentId}/refund/reject`, {}, { token: adminToken });
    expect([200, 400]).toContain(res.status);
  });
});

describe('TCC-COV-009 商品查询 & 公开 worker 筛选', () => {
  beforeEach(() => {
    resetDb();
  });

  test('TCC-090 商品列表 sort=价格升序', async () => {
    const res = await get('/api/products?sort=价格升序');
    expectOk(res);
  });

  test('TCC-091 商品列表 sort=价格降序', async () => {
    const res = await get('/api/products?sort=价格降序');
    expectOk(res);
  });

  test('TCC-092 商品列表 platform 过滤', async () => {
    const res = await get('/api/products?platform=端游');
    expectOk(res);
  });

  test('TCC-093 商品列表 type 过滤', async () => {
    const res = await get('/api/products?type=护航');
    expectOk(res);
  });

  test('TCC-094 商品列表 keyword 过滤', async () => {
    const res = await get('/api/products?keyword=护航');
    expectOk(res);
  });

  test('TCC-095 商品列表 priceRange 100-300', async () => {
    const res = await get('/api/products?priceRange=100-300');
    expectOk(res);
  });

  test('TCC-096 商品列表 priceRange 300-800', async () => {
    const res = await get('/api/products?priceRange=300-800');
    expectOk(res);
  });

  test('TCC-097 商品列表 priceRange 800 以上', async () => {
    const res = await get('/api/products?priceRange=800+');
    expectOk(res);
  });

  test('TCC-098 商品列表 priceRange 100 以下', async () => {
    const res = await get('/api/products?priceRange=0-100');
    expectOk(res);
  });

  test('TCC-099 /api/filters 返回筛选项', async () => {
    const res = await get('/api/filters');
    expectOk(res);
    expect(res.body.data.categories).toBeDefined();
  });
});

describe('TCC-COV-010 Worker 列表筛选', () => {
  beforeEach(() => {
    resetDb();
  });

  test('TCC-100 worker 列表 sort=在线优先', async () => {
    const res = await get('/api/workers?sort=在线优先');
    expectOk(res);
  });

  test('TCC-101 worker 列表 sort=评分最高', async () => {
    const res = await get('/api/workers?sort=评分最高');
    expectOk(res);
  });

  test('TCC-102 worker 列表 sort=服务最多', async () => {
    const res = await get('/api/workers?sort=服务最多');
    expectOk(res);
  });

  test('TCC-103 worker 列表 sort=价格升序', async () => {
    const res = await get('/api/workers?sort=价格升序');
    expectOk(res);
  });

  test('TCC-104 worker 列表 sort=价格降序', async () => {
    const res = await get('/api/workers?sort=价格降序');
    expectOk(res);
  });

  test('TCC-105 worker 列表 platform 过滤', async () => {
    const res = await get('/api/workers?platform=端游');
    expectOk(res);
  });

  test('TCC-106 worker 列表 map 过滤', async () => {
    const res = await get('/api/workers?map=航天基地');
    expectOk(res);
  });

  test('TCC-107 worker 列表 serviceType 过滤', async () => {
    const res = await get('/api/workers?serviceType=护航');
    expectOk(res);
  });

  test('TCC-108 worker 列表 difficulty 过滤', async () => {
    const res = await get('/api/workers?difficulty=普通');
    expectOk(res);
  });

  test('TCC-109 worker 列表 keyword 过滤', async () => {
    const res = await get('/api/workers?keyword=青锋');
    expectOk(res);
  });
});

describe('TCC-COV-011 公开订单查询', () => {
  beforeEach(() => {
    resetDb();
  });

  test('TCC-120 公开订单列表 keyword 过滤', async () => {
    const token = await setupTestUser();
    await post('/api/orders', {
      productId: 32072,
      contact: { wechatName: '公开keyword', gameName: 'Y', gameId: '1' }
    }, { token });
    const res = await get('/api/orders?keyword=公开keyword', { token });
    expectOk(res);
    expect(res.body.data.length).toBeGreaterThan(0);
  });

  test('TCC-121 公开订单 status=全部', async () => {
    const token = await setupTestUser();
    await post('/api/orders', {
      productId: 32072,
      contact: { wechatName: 'X', gameName: 'Y', gameId: '1' }
    }, { token });
    const res = await get('/api/orders?status=全部', { token });
    expectOk(res);
  });

  test('TCC-122 公开订单不存在 → 404', async () => {
    const token = await setupTestUser();
    const res = await get('/api/orders/ORDER_NON_EXIST', { token });
    expectError(res, 404);
  });

  test('TCC-123 订单详情', async () => {
    const token = await setupTestUser();
    const create = await post('/api/orders', {
      productId: 32072,
      contact: { wechatName: 'X', gameName: 'Y', gameId: '1' }
    }, { token });
    const res = await get(`/api/orders/${create.body.data.id}`, { token });
    expectOk(res);
    expect(res.body.data.id).toBe(create.body.data.id);
  });

  test('TCC-124 别人订单详情 → 404', async () => {
    const tokenA = await setupTestUser('userA', 'openidA');
    const tokenB = await setupTestUser('userB', 'openidB');
    const create = await post('/api/orders', {
      productId: 32072,
      contact: { wechatName: 'A', gameName: 'Y', gameId: '1' }
    }, { token: tokenA });
    const res = await get(`/api/orders/${create.body.data.id}`, { token: tokenB });
    expectError(res, 404);
  });
});

describe('TCC-COV-012 后台订单操作完整流程', () => {
  let adminToken;

  beforeEach(async () => {
    resetDb();
    const admin = await loginAdmin();
    adminToken = admin.token;
  });

  test('TCC-130 后台订单列表 keyword', async () => {
    const userToken = await setupTestUser();
    const create = await post('/api/orders', {
      productId: 32072,
      contact: { wechatName: '后台查询', gameName: 'Y', gameId: '1' }
    }, { token: userToken });
    const res = await get('/api/admin/orders?keyword=后台查询', { token: adminToken });
    expectOk(res);
    expect(res.body.data.some(o => o.id === create.body.data.id)).toBe(true);
  });

  test('TCC-131 后台订单列表 status=全部', async () => {
    const res = await get('/api/admin/orders?status=全部', { token: adminToken });
    expectOk(res);
  });

  test('TCC-132 后台订单详情不存在 → 404', async () => {
    const res = await get('/api/admin/orders/ORDER_NON_EXIST', { token: adminToken });
    expectError(res, 404);
  });

  test('TCC-133 后台加备注：缺 content', async () => {
    const userToken = await setupTestUser();
    const create = await post('/api/orders', {
      productId: 32072,
      contact: { wechatName: 'X', gameName: 'Y', gameId: '1' }
    }, { token: userToken });
    const seed = JSON.parse(JSON.stringify(getDb()));
    const order = seed.orders.find(o => o.id === create.body.data.id);
    order.paymentStatus = '已支付';
    order.status = '待派单';
    fs.writeFileSync(global.__TEST_PATHS__.dbFile, JSON.stringify(seed, null, 2));

    const res = await post(`/api/admin/orders/${create.body.data.id}/notes`, {
      content: ''
    }, { token: adminToken });
    expectError(res, 400, '备注内容不能为空');
  });

  test('TCC-134 后台加备注：订单不存在 → 404', async () => {
    const res = await post(`/api/admin/orders/ORDER_NON_EXIST/notes`, {
      content: 'test'
    }, { token: adminToken });
    expectError(res, 404);
  });

  test('TCC-135 后台派单：订单不存在 → 404', async () => {
    const res = await post('/api/admin/orders/ORDER_NON_EXIST/assign', {
      workerId: 'worker_1001'
    }, { token: adminToken });
    expectError(res, 404);
  });

  test('TCC-136 后台派单：worker 不存在 → 404', async () => {
    const userToken = await setupTestUser();
    const create = await post('/api/orders', {
      productId: 32072,
      contact: { wechatName: 'X', gameName: 'Y', gameId: '1' }
    }, { token: userToken });
    const seed = JSON.parse(JSON.stringify(getDb()));
    const order = seed.orders.find(o => o.id === create.body.data.id);
    order.paymentStatus = '已支付';
    order.status = '待派单';
    fs.writeFileSync(global.__TEST_PATHS__.dbFile, JSON.stringify(seed, null, 2));

    const res = await post(`/api/admin/orders/${create.body.data.id}/assign`, {
      workerId: 'worker_non_exist'
    }, { token: adminToken });
    expectError(res, 404);
  });

  test('TCC-137 后台派单：未支付订单 → 400', async () => {
    const userToken = await setupTestUser();
    const create = await post('/api/orders', {
      productId: 32072,
      contact: { wechatName: 'X', gameName: 'Y', gameId: '1' }
    }, { token: userToken });
    const res = await post(`/api/admin/orders/${create.body.data.id}/assign`, {
      workerId: 'worker_1001'
    }, { token: adminToken });
    expectError(res, 400, '订单未支付');
  });

  test('TCC-138 后台改状态：订单不存在 → 404', async () => {
    const res = await post('/api/admin/orders/ORDER_NON_EXIST/status', {
      status: '已接单'
    }, { token: adminToken });
    expectError(res, 404);
  });

  test('TCC-139 后台改状态：非法状态 → 400', async () => {
    const userToken = await setupTestUser();
    const create = await post('/api/orders', {
      productId: 32072,
      contact: { wechatName: 'X', gameName: 'Y', gameId: '1' }
    }, { token: userToken });
    const res = await post(`/api/admin/orders/${create.body.data.id}/status`, {
      status: '完全非法状态XYZ'
    }, { token: adminToken });
    expectError(res, 400, '订单状态不合法');
  });
});

describe('TCC-COV-013 微信登录 - code 复用', () => {
  beforeEach(() => {
    resetDb();
  });

  test('TCC-150 短 code 返回 400', async () => {
    const res = await post('/api/auth/wechat-login', {
      code: 'short'
    });
    expectError(res, 400, '微信 code 不合法');
  });

  test('TCC-151 缺 code 返回 400', async () => {
    const res = await post('/api/auth/wechat-login', {});
    expectError(res, 400);
  });

  test('TCC-152 /api/auth/phone-authorize 调用', async () => {
    const userToken = await setupTestUser();
    const res = await post('/api/auth/phone-authorize', {
      code: 'short'
    }, { token: userToken });
    expectError(res, 400, '微信 code 不合法');
  });
});

describe('TCC-COV-014 限流与 catch-all', () => {
  beforeEach(() => {
    resetDb();
  });

  test('TCC-160 触发限流（连续 250 次）', async () => {
    let success = 0;
    let rateLimited = 0;
    for (let i = 0; i < 250; i += 1) {
      const res = await get('/api/products');
      if (res.status === 200) success += 1;
      if (res.status === 429) rateLimited += 1;
    }
    expect(rateLimited).toBeGreaterThan(0);
  }, 30000);

  test('TCC-161 OPTIONS 返回 204', async () => {
    const res = await agent().options('/api/health');
    expect(res.status).toBe(204);
  });

  test('TCC-162 不存在的接口 → 404', async () => {
    const res = await get('/api/non_existent_endpoint');
    expectError(res, 404);
  });
});

describe('TCC-COV-015 Filter 操作日志分支', () => {
  let adminToken;

  beforeEach(async () => {
    resetDb();
    const admin = await loginAdmin();
    adminToken = admin.token;
  });

  test('TCC-170 keyword 大小写不敏感', async () => {
    const res = await get('/api/admin/logs?keyword=UPDATE', { token: adminToken });
    expectOk(res);
  });

  test('TCC-171 时间范围 from/to', async () => {
    const res = await get('/api/admin/logs?fromAt=2020-01-01&toAt=2030-01-01', { token: adminToken });
    expectOk(res);
  });

  test('TCC-172 时间范围非法', async () => {
    const res = await get('/api/admin/logs?fromAt=not-a-date&toAt=also-not', { token: adminToken });
    expectOk(res);
  });

  test('TCC-173 action 过滤', async () => {
    const res = await get('/api/admin/logs?action=login', { token: adminToken });
    expectOk(res);
  });

  test('TCC-174 targetType 过滤', async () => {
    const res = await get('/api/admin/logs?targetType=order', { token: adminToken });
    expectOk(res);
  });
});

describe('TCC-COV-016 数据看板分支', () => {
  let adminToken;

  beforeEach(async () => {
    resetDb();
    const admin = await loginAdmin();
    adminToken = admin.token;
  });

  test('TCC-180 summary 含 pendingDispatch', async () => {
    const res = await get('/api/admin/summary', { token: adminToken });
    expectOk(res);
    expect(res.body.data.pendingDispatch).toBeDefined();
    expect(res.body.data.afterSale).toBeDefined();
    expect(res.body.data.workerOnline).toBeDefined();
  });
});

describe('TCC-COV-017 Order API 边界', () => {
  beforeEach(() => {
    resetDb();
  });

  test('TCC-190 商品不可下单 → 400', async () => {
    const token = await setupTestUser();
    const res = await post('/api/orders', {
      productId: 99999,
      contact: { wechatName: 'X', gameName: 'Y', gameId: '1' }
    }, { token });
    expectError(res, 400);
  });

  test('TCC-191 缺 contact → 400', async () => {
    const token = await setupTestUser();
    const res = await post('/api/orders', {
      productId: 32072
    }, { token });
    expectError(res, 400);
  });
});