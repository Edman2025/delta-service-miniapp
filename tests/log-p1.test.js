'use strict';

const { get, post, expectOk, expectError, resetDb, loginAdmin, getDb } = require('./helpers/test-utils');
const fs = require('fs');

async function seedLogs(count = 30) {
  const seed = JSON.parse(JSON.stringify(getDb()));
  for (let i = 0; i < count; i += 1) {
    seed.operationLogs.unshift({
      id: `LOG${Date.now()}_${i}`,
      actor: i % 2 === 0 ? 'admin_alice' : 'admin_bob',
      action: i % 3 === 0 ? 'update_product' : (i % 3 === 1 ? 'update_worker' : 'assign_order'),
      targetType: i % 3 === 0 ? 'product' : (i % 3 === 1 ? 'worker' : 'order'),
      targetId: `T${i}`,
      detail: `日志 ${i}：操作详情描述`,
      createdAt: `2026-06-${String(1 + (i % 28)).padStart(2, '0')} 10:00:00`
    });
  }
  fs.writeFileSync(global.__TEST_PATHS__.dbFile, JSON.stringify(seed, null, 2));
}

describe('TCA-LOG 日志高级搜索 (P1)', () => {
  let adminToken;

  beforeEach(async () => {
    resetDb();
    const admin = await loginAdmin();
    adminToken = admin.token;
  });

  test('按 actor 过滤', async () => {
    await seedLogs(20);
    const res = await get('/api/admin/logs?keyword=admin_alice', { token: adminToken });
    expectOk(res);
    expect(res.body.data.length).toBeGreaterThan(0);
    expect(res.body.data.every(l => l.actor === 'admin_alice')).toBe(true);
  });

  test('按 action 过滤', async () => {
    await seedLogs(20);
    const res = await get('/api/admin/logs?action=update_product', { token: adminToken });
    expectOk(res);
    expect(res.body.data.every(l => l.action === 'update_product')).toBe(true);
  });

  test('按 targetType 过滤', async () => {
    await seedLogs(20);
    const res = await get('/api/admin/logs?targetType=worker', { token: adminToken });
    expectOk(res);
    expect(res.body.data.every(l => l.targetType === 'worker')).toBe(true);
  });

  test('按时间范围过滤', async () => {
    await seedLogs(20);
    const res = await get('/api/admin/logs?fromAt=2026-06-10T00:00:00&toAt=2026-06-20T23:59:59', { token: adminToken });
    expectOk(res);
    expect(res.body.data.length).toBeGreaterThan(0);
  });

  test('组合过滤：actor + action', async () => {
    await seedLogs(20);
    const res = await get('/api/admin/logs?keyword=admin_alice&action=update_product', { token: adminToken });
    expectOk(res);
    expect(res.body.data.every(l => l.actor === 'admin_alice' && l.action === 'update_product')).toBe(true);
  });

  test('空结果', async () => {
    await seedLogs(5);
    const res = await get('/api/admin/logs?keyword=NonExistentKey_xyz', { token: adminToken });
    expectOk(res);
    expect(res.body.data).toEqual([]);
    expect(res.body.meta.total).toBe(0);
  });
});

describe('TCA-LOG-007 筛选项缓存 (P1)', () => {
  let adminToken;

  beforeEach(async () => {
    resetDb();
    const admin = await loginAdmin();
    adminToken = admin.token;
  });

  test('GET /api/admin/logs/options 返回筛选项', async () => {
    await seedLogs(10);
    const res = await get('/api/admin/logs/options', { token: adminToken });
    expectOk(res);
    expect(Array.isArray(res.body.data.actionOptions)).toBe(true);
    expect(Array.isArray(res.body.data.targetTypeOptions)).toBe(true);
    expect(res.body.data.actionOptions).toContain('update_product');
    expect(res.body.data.targetTypeOptions).toContain('order');
  });

  test('options 按动作过滤后只返回相关 targetType', async () => {
    await seedLogs(20);
    const res = await get('/api/admin/logs/options?action=update_product', { token: adminToken });
    expectOk(res);
    expect(res.body.data.actionOptions).toContain('update_product');
    expect(res.body.data.targetTypeOptions).toEqual(['product']);
  });
});

describe('TCA-LOG-009 日志导出 (P1)', () => {
  let adminToken;

  beforeEach(async () => {
    resetDb();
    const admin = await loginAdmin();
    adminToken = admin.token;
  });

  test('all=true 返回所有日志（不分页）', async () => {
    await seedLogs(20);
    const res = await get('/api/admin/logs?all=true&limit=100', { token: adminToken });
    expectOk(res);
    expect(res.body.data.length).toBeGreaterThanOrEqual(20);
  });

  test('all=1 等价于 all=true', async () => {
    await seedLogs(10);
    const res1 = await get('/api/admin/logs?all=true', { token: adminToken });
    const res2 = await get('/api/admin/logs?all=1', { token: adminToken });
    expectOk(res1);
    expectOk(res2);
    expect(res1.body.data.length).toBe(res2.body.data.length);
  });

  test('limit=5000 生效', async () => {
    await seedLogs(50);
    const res = await get('/api/admin/logs?all=true&limit=5000', { token: adminToken });
    expectOk(res);
    expect(res.body.meta.limit).toBe(5000);
  });

  test('limit 字符串解析', async () => {
    const res = await get('/api/admin/logs?limit=abc', { token: adminToken });
    expectOk(res);
    expect(res.body.meta.limit).toBeGreaterThan(0);
  });
});

describe('TCA-LOG 退款链路日志追溯 (P1)', () => {
  let adminToken;

  beforeEach(async () => {
    resetDb();
    const admin = await loginAdmin();
    adminToken = admin.token;
  });

  test('退款三步链路：request → complete', async () => {
    const userToken = await setupTestUser('user_test', 'openid_test');
    const createRes = await post('/api/orders', {
      productId: 32072,
      contact: { wechatName: 'X', gameName: 'Y', gameId: '1' }
    }, { token: userToken });
    const orderId = createRes.body.data.id;
    const seed = JSON.parse(JSON.stringify(getDb()));
    const order = seed.orders.find(o => o.id === orderId);
    order.paymentStatus = '已支付';
    order.status = '待派单';
    const paymentId = `PAY${Date.now()}`;
    seed.payments.unshift({
      id: paymentId, orderId, channel: 'wechat_jsapi', amount: order.amount, status: '已支付',
      transactionId: 'wx_test', prepayPackage: 'prepay_id=test', createdAt: '2026-06-09 12:00:00', paidAt: '2026-06-09 12:00:00'
    });
    fs.writeFileSync(global.__TEST_PATHS__.dbFile, JSON.stringify(seed, null, 2));

    await post(`/api/admin/payments/${paymentId}/refund`, { amount: 100 }, { token: adminToken });
    await post(`/api/admin/payments/${paymentId}/refund/complete`, { note: 'done' }, { token: adminToken });

    const logs = await get('/api/admin/logs?keyword=refund', { token: adminToken });
    expectOk(logs);
    const actions = logs.body.data.map(l => l.action);
    expect(actions).toContain('request_refund');
    expect(actions).toContain('complete_refund');
  });
});

async function setupTestUser(userId, openid) {
  const seed = JSON.parse(JSON.stringify(getDb()));
  if (!seed.users) seed.users = [];
  if (!seed.users.find(u => u.id === userId)) {
    seed.users.unshift({
      id: userId,
      openid,
      unionid: '',
      nickName: 'Test User',
      avatarUrl: '',
      createdAt: '2026-01-01 00:00:00',
      updatedAt: '2026-01-01 00:00:00'
    });
    fs.writeFileSync(global.__TEST_PATHS__.dbFile, JSON.stringify(seed, null, 2));
  }
  return require('./helpers/test-utils').makeUserToken({ id: userId, openid });
}
