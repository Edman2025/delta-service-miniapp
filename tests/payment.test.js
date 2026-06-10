'use strict';

const { post, expectOk, expectError, resetDb, setupTestUser, getDb } = require('./helpers/test-utils');
const fs = require('fs');

async function createPaidOrder(token) {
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
  seed.payments.unshift({
    id: `PAY${Date.now()}`,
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
  return orderId;
}

describe('TCB-ORDER-CREATE-015 微信支付配置缺失', () => {
  beforeEach(() => {
    resetDb();
  });

  test('配置存在时可调起预下单（不验证微信响应）', async () => {
    const token = await setupTestUser();
    const createRes = await post('/api/orders', {
      productId: 32072,
      contact: { wechatName: 'X', gameName: 'Y', gameId: '1' }
    }, { token });
    const orderId = createRes.body.data.id;

    const res = await post(`/api/orders/${orderId}/payment`, {}, { token });
    if (res.status === 200) {
      expect(res.body.data.timeStamp).toBeDefined();
      expect(res.body.data.nonceStr).toBeDefined();
      expect(res.body.data.package).toMatch(/^prepay_id=/);
      expect(res.body.data.paySign).toBeDefined();
      expect(res.body.data.signType).toBe('RSA');
    } else {
      expect([400, 500, 503]).toContain(res.status);
    }
  });
});

describe('TCM-API-014 微信支付配置缺失', () => {
  test('缺 WECHAT_MCH_ID 时预下单返回 500/503', async () => {
    const original = process.env.WECHAT_MCH_ID;
    delete process.env.WECHAT_MCH_ID;

    try {
      const { resetDb: reset } = require('./helpers/test-utils');
      reset();
      const token = await setupTestUser();
      const createRes = await post('/api/orders', {
        productId: 32072,
        contact: { wechatName: 'X', gameName: 'Y', gameId: '1' }
      }, { token });
      const orderId = createRes.body.data.id;

      const res = await post(`/api/orders/${orderId}/payment`, {}, { token });
      expect([500, 503]).toContain(res.status);
      expect(res.body.message).toContain('微信支付未配置');
      expect(res.body.message).toContain('WECHAT_MCH_ID');
    } finally {
      process.env.WECHAT_MCH_ID = original;
    }
  });
});

describe('TCM-API-005/006 支付回调', () => {
  beforeEach(() => {
    resetDb();
  });

  test('缺少验签头的回调返回 FAIL', async () => {
    const res = await post('/api/pay/wechat/notify', {
      resource: { algorithm: 'AEAD_AES_256_GCM', ciphertext: 'x', nonce: 'y' }
    });
    expect(res.body.code).toBe('FAIL');
  });

  test('错误签名的回调返回 FAIL', async () => {
    const res = await post('/api/pay/wechat/notify', {
      resource: { algorithm: 'AEAD_AES_256_GCM', ciphertext: 'x', nonce: 'y' }
    }).set('wechatpay-serial', 'invalid-serial')
      .set('wechatpay-signature', 'invalid-sig')
      .set('wechatpay-timestamp', String(Math.floor(Date.now() / 1000)))
      .set('wechatpay-nonce', 'nonce');
    expect(res.body.code).toBe('FAIL');
  });
});

describe('TCM-API-017 支付成功主动同步', () => {
  beforeEach(() => {
    resetDb();
    delete process.env.WECHAT_PAY_MOCK_TRADE_STATE;
    delete process.env.WECHAT_PAY_MOCK_TRANSACTION_ID;
    delete process.env.WECHAT_PAY_MOCK_SUCCESS_TIME;
  });

  afterEach(() => {
    delete process.env.WECHAT_PAY_MOCK_TRADE_STATE;
    delete process.env.WECHAT_PAY_MOCK_TRANSACTION_ID;
    delete process.env.WECHAT_PAY_MOCK_SUCCESS_TIME;
  });

  async function createPendingOrder(token) {
    const createRes = await post('/api/orders', {
      productId: 32072,
      contact: {
        wechatName: 'Sync User',
        gameName: 'Delta',
        gameId: '10001',
        demand: '护航端游',
        platform: 'PC',
        mode: '烽火地带',
        serviceTime: '立即开始'
      }
    }, { token });
    expectOk(createRes);
    const orderId = createRes.body.data.id;
    const seed = getDb();
    seed.payments.unshift({
      id: `PAY_SYNC_${Date.now()}`,
      orderId,
      channel: 'wechat_jsapi',
      amount: createRes.body.data.amount,
      status: '待支付',
      transactionId: '',
      prepayPackage: 'prepay_id=sync_test',
      createdAt: '2026-06-10 11:00:00',
      paidAt: ''
    });
    fs.writeFileSync(global.__TEST_PATHS__.dbFile, JSON.stringify(seed, null, 2));
    return orderId;
  }

  test('微信查单 SUCCESS 后订单进入待派单并更新支付流水', async () => {
    const token = await setupTestUser();
    const orderId = await createPendingOrder(token);
    process.env.WECHAT_PAY_MOCK_TRADE_STATE = 'SUCCESS';
    process.env.WECHAT_PAY_MOCK_TRANSACTION_ID = 'wx_sync_success_001';

    const res = await post(`/api/orders/${orderId}/payment/sync`, {}, { token });

    expectOk(res);
    expect(res.body.data.id).toBe(orderId);
    expect(res.body.data.paymentStatus).toBe('已支付');
    expect(res.body.data.status).toBe('待派单');
    const db = getDb();
    const order = db.orders.find(item => item.id === orderId);
    const payment = db.payments.find(item => item.orderId === orderId);
    expect(order.paymentStatus).toBe('已支付');
    expect(order.status).toBe('待派单');
    expect(payment.status).toBe('已支付');
    expect(payment.transactionId).toBe('wx_sync_success_001');
    expect(db.operationLogs.some(log => log.action === 'payment_notify' && log.targetId === orderId)).toBe(true);
  });

  test('已支付订单重复同步直接返回当前订单，不依赖微信查单配置', async () => {
    const token = await setupTestUser();
    const orderId = await createPaidOrder(token);
    const originalMchId = process.env.WECHAT_MCH_ID;
    delete process.env.WECHAT_MCH_ID;

    try {
      const res = await post(`/api/orders/${orderId}/payment/sync`, {}, { token });
      expectOk(res);
      expect(res.body.data.paymentStatus).toBe('已支付');
      expect(res.body.data.status).toBe('待派单');
    } finally {
      process.env.WECHAT_MCH_ID = originalMchId;
    }
  });

  test('待支付订单同步时支付配置缺失返回 503', async () => {
    const token = await setupTestUser();
    const orderId = await createPendingOrder(token);
    const originalMchId = process.env.WECHAT_MCH_ID;
    delete process.env.WECHAT_MCH_ID;

    try {
      const res = await post(`/api/orders/${orderId}/payment/sync`, {}, { token });
      expectError(res, 503, '微信支付未配置');
      expect(res.body.message).toContain('WECHAT_MCH_ID');
    } finally {
      process.env.WECHAT_MCH_ID = originalMchId;
    }
  });

  test('微信查单未支付时保留待支付并写入同步日志', async () => {
    const token = await setupTestUser();
    const orderId = await createPendingOrder(token);
    process.env.WECHAT_PAY_MOCK_TRADE_STATE = 'NOTPAY';

    const res = await post(`/api/orders/${orderId}/payment/sync`, {}, { token });

    expectOk(res);
    expect(res.body.data.paymentStatus).toBe('待支付');
    expect(res.body.data.status).toBe('待支付');
    const db = getDb();
    expect(db.operationLogs.some(log => log.action === 'sync_payment_pending' && log.targetId === orderId)).toBe(true);
  });
});
