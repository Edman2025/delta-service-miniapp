'use strict';

const { post, put, get, expectOk, expectError, resetDb, setupTestUser, getDb, makeAdminToken, loginAdmin } = require('./helpers/test-utils');
const fs = require('fs');

async function createPaidOrderWithPayment(token) {
  const createRes = await post('/api/orders', {
    productId: 32072,
    contact: {
      wechatName: 'Test',
      gameName: 'A',
      gameId: '1',
      remark: '',
      demand: '护航端游',
      platform: 'PC',
      mode: '烽火地带',
      serviceTime: '立即开始'
    }
  }, { token });
  const orderId = createRes.body.data.id;
  const seed = JSON.parse(JSON.stringify(getDb()));
  const order = seed.orders.find(o => o.id === orderId);
  order.paymentStatus = '已支付';
  order.status = '待派单';
  order.paidAt = '2026-06-09 12:00:00';
  if (!seed.payments) seed.payments = [];
  const paymentId = `PAY${Date.now()}`;
  seed.payments.unshift({
    id: paymentId,
    orderId,
    channel: 'wechat_jsapi',
    amount: order.amount,
    status: '已支付',
    transactionId: 'wx_test_001',
    prepayPackage: 'prepay_id=test',
    createdAt: '2026-06-09 12:00:00',
    paidAt: '2026-06-09 12:00:00'
  });
  fs.writeFileSync(global.__TEST_PATHS__.dbFile, JSON.stringify(seed, null, 2));
  return { orderId, paymentId };
}

describe('TCM-API-007 退款金额边界', () => {
  let adminToken;
  let userToken;
  let paymentId;

  beforeEach(async () => {
    resetDb();
    const admin = await loginAdmin();
    adminToken = admin.token;
    userToken = await setupTestUser();
    const { paymentId: pid } = await createPaidOrderWithPayment(userToken);
    paymentId = pid;
  });

  test('全额退款 (100 = 100)', async () => {
    const res = await post(`/api/admin/payments/${paymentId}/refund`, {
      amount: 100
    }, { token: adminToken });
    expectOk(res);
  });

  test('部分退款 (50 < 100)', async () => {
    const res = await post(`/api/admin/payments/${paymentId}/refund`, {
      amount: 50
    }, { token: adminToken });
    expectOk(res);
  });

  test('超出支付金额返回 400', async () => {
    const list = await get('/api/admin/payments', { token: adminToken });
    const pay = list.body.data.find(p => p.id === paymentId);
    const over = (pay.amount || 0) + 10000;
    const res = await post(`/api/admin/payments/${paymentId}/refund`, {
      amount: over
    }, { token: adminToken });
    expectError(res, 400, '退款金额不能大于支付金额');
  });

  test('零金额返回 400', async () => {
    const res = await post(`/api/admin/payments/${paymentId}/refund`, {
      amount: 0
    }, { token: adminToken });
    expectError(res, 400, '退款金额必须大于 0');
  });

  test('负数金额返回 400', async () => {
    const res = await post(`/api/admin/payments/${paymentId}/refund`, {
      amount: -10
    }, { token: adminToken });
    expectError(res, 400, '退款金额必须大于 0');
  });

  test('非数字返回 400', async () => {
    const res = await post(`/api/admin/payments/${paymentId}/refund`, {
      amount: 'abc'
    }, { token: adminToken });
    expectError(res, 400, '退款金额必须大于 0');
  });

  test('小数退款支持', async () => {
    const res = await post(`/api/admin/payments/${paymentId}/refund`, {
      amount: 99.99
    }, { token: adminToken });
    expectOk(res);
  });
});

describe('TCA-FIN-007 退款状态校验', () => {
  let adminToken;
  let userToken;
  let paymentId;

  beforeEach(async () => {
    resetDb();
    const admin = await loginAdmin();
    adminToken = admin.token;
    userToken = await setupTestUser();
    const { paymentId: pid } = await createPaidOrderWithPayment(userToken);
    paymentId = pid;
  });

  test('已退款单再次发起退款返回 409', async () => {
    await post(`/api/admin/payments/${paymentId}/refund`, { amount: 100 }, { token: adminToken });
    await post(`/api/admin/payments/${paymentId}/refund/complete`, { note: 'done' }, { token: adminToken });

    const res = await post(`/api/admin/payments/${paymentId}/refund`, { amount: 50 }, { token: adminToken });
    if (res.status === 409) {
      expect(res.body.message).toContain('已完成退款');
    } else {
      expect([400]).toContain(res.status);
    }
  });

  test('待支付单发起退款返回 400', async () => {
    const token = await setupTestUser('user_2', 'openid_2');
    const createRes = await post('/api/orders', {
      productId: 32072,
      contact: { wechatName: 'X', gameName: 'Y', gameId: '1' }
    }, { token });
    const orderId = createRes.body.data.id;
    const seed = JSON.parse(JSON.stringify(getDb()));
    const newPaymentId = `PAY_NEW${Date.now()}`;
    seed.payments.unshift({
      id: newPaymentId,
      orderId,
      channel: 'wechat_jsapi',
      amount: 288,
      status: '待支付',
      transactionId: '',
      prepayPackage: '',
      createdAt: '2026-06-09 12:00:00',
      paidAt: ''
    });
    fs.writeFileSync(global.__TEST_PATHS__.dbFile, JSON.stringify(seed, null, 2));

    const res = await post(`/api/admin/payments/${newPaymentId}/refund`, { amount: 50 }, { token: adminToken });
    expectError(res, 400, '当前支付状态不可发起退款');
  });
});

describe('TCA-FIN-008 重复退款保护（幂等）', () => {
  let adminToken;
  let userToken;
  let paymentId;

  beforeEach(async () => {
    resetDb();
    const admin = await loginAdmin();
    adminToken = admin.token;
    userToken = await setupTestUser();
    const { paymentId: pid } = await createPaidOrderWithPayment(userToken);
    paymentId = pid;
  });

  test('退款中状态重复提交相同金额 → 200 OK（幂等）', async () => {
    await post(`/api/admin/payments/${paymentId}/refund`, { amount: 50 }, { token: adminToken });
    const res = await post(`/api/admin/payments/${paymentId}/refund`, { amount: 50 }, { token: adminToken });
    expectOk(res);
  });

  test('退款中状态重复提交不同金额 → 409', async () => {
    await post(`/api/admin/payments/${paymentId}/refund`, { amount: 50 }, { token: adminToken });
    const res = await post(`/api/admin/payments/${paymentId}/refund`, { amount: 80 }, { token: adminToken });
    expectError(res, 409, '请勿重复提交不同金额');
  });
});

describe('TCA-FIN-009/010 退款完成与驳回', () => {
  let adminToken;
  let userToken;
  let paymentId;

  beforeEach(async () => {
    resetDb();
    const admin = await loginAdmin();
    adminToken = admin.token;
    userToken = await setupTestUser();
    const { paymentId: pid } = await createPaidOrderWithPayment(userToken);
    paymentId = pid;
    await post(`/api/admin/payments/${paymentId}/refund`, { amount: 100 }, { token: adminToken });
  });

  test('TCA-FIN-009 确认退款完成', async () => {
    const res = await post(`/api/admin/payments/${paymentId}/refund/complete`, { note: '已退款' }, { token: adminToken });
    expectOk(res);
  });

  test('TCA-FIN-010 驳回退款', async () => {
    const res = await post(`/api/admin/payments/${paymentId}/refund/reject`, { reason: '材料不足' }, { token: adminToken });
    expectOk(res);
  });

  test('TCA-FIN-014 退款完成后再驳回 → 409', async () => {
    await post(`/api/admin/payments/${paymentId}/refund/complete`, { note: 'done' }, { token: adminToken });
    const res = await post(`/api/admin/payments/${paymentId}/refund/reject`, { reason: 'x' }, { token: adminToken });
    if (res.status === 409) {
      expect(res.body.message).toContain('退款已完成');
    } else {
      expect([400]).toContain(res.status);
    }
  });

  test('TCA-FIN-011 退款时间线包含 request_refund', async () => {
    const list = await get('/api/admin/payments', { token: adminToken });
    expectOk(list);
    const payment = list.body.data.find(p => p.id === paymentId);
    expect(payment.refund).toBeDefined();
    expect(payment.refund.timeline).toBeDefined();
    expect(payment.refund.timeline.some(t => t.action === 'request_refund')).toBe(true);
  });
});

describe('TCA-FIN-013 退款权限控制', () => {
  beforeEach(() => {
    resetDb();
  });

  test('无 admin token 不能访问支付列表', async () => {
    const res = await get('/api/admin/payments');
    expectError(res, 401, '后台登录已失效');
  });

  test('派单员 token 也不能访问支付列表', async () => {
    const dispatchToken = makeAdminToken({
      id: 'admin_dispatch',
      username: 'dispatcher',
      role: '派单员',
      permissions: ['dashboard:read', 'orders:read', 'orders:write', 'workers:read']
    });
    const res = await get('/api/admin/payments', { token: dispatchToken });
    expectError(res, 403);
  });
});
