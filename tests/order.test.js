'use strict';

const { get, post, expectOk, expectError, resetDb, setupTestUser, getDb } = require('./helpers/test-utils');
const fs = require('fs');

describe('TCM-API-002 创建订单', () => {
  beforeEach(() => {
    resetDb();
  });

  test('未登录创建订单返回 401', async () => {
    const res = await post('/api/orders', {
      productId: 32072,
      contact: { wechatName: 'X', gameName: 'Y', gameId: '1' }
    });
    expectError(res, 401);
  });

  test('商品不存在返回 400', async () => {
    const token = await setupTestUser();
    const res = await post('/api/orders', {
      productId: 99999,
      contact: { wechatName: 'X', gameName: 'Y', gameId: '1' }
    }, { token });
    expectError(res, 400, '商品不可下单');
  });

  test('商品下架返回 400', async () => {
    const token = await setupTestUser();
    const seed = JSON.parse(JSON.stringify(getDb()));
    seed.products[0].status = '下架';
    const fs = require('fs');
    fs.writeFileSync(global.__TEST_PATHS__.dbFile, JSON.stringify(seed, null, 2));

    const res = await post('/api/orders', {
      productId: seed.products[0].id,
      contact: { wechatName: 'X', gameName: 'Y', gameId: '1' }
    }, { token });
    expectError(res, 400, '商品不可下单');
  });

  test('指定忙碌打手（非预约）返回 400', async () => {
    const token = await setupTestUser();
    const seed = JSON.parse(JSON.stringify(getDb()));
    seed.workers[0].status = '忙碌';
    seed.workers[0].canBeSelected = false;
    const fs = require('fs');
    fs.writeFileSync(global.__TEST_PATHS__.dbFile, JSON.stringify(seed, null, 2));

    const res = await post('/api/orders', {
      productId: 32072,
      selectedWorkerId: seed.workers[0].id,
      reserveWorker: false,
      contact: { wechatName: 'X', gameName: 'Y', gameId: '1' }
    }, { token });
    expectError(res, 400, '不可即时指定');
  });

  test('正常创建订单返回 201 待支付状态', async () => {
    const token = await setupTestUser();
    const res = await post('/api/orders', {
      productId: 32072,
      contact: {
        wechatName: 'TestUser',
        gameName: 'DeltaRunner',
        gameId: '12345',
        remark: '优先推进',
        demand: '护航端游',
        platform: 'PC',
        mode: '烽火地带',
        serviceTime: '立即开始'
      }
    }, { token });
    expect(res.status).toBe(201);
    expect(res.body.data.status).toBe('待支付');
    expect(res.body.data.paymentStatus).toBe('待支付');
    expect(res.body.data.dispatchType).toBe('platform');
    expect(res.body.data.productId).toBe(32072);
  });

  test('指定可接单打手创建订单', async () => {
    const token = await setupTestUser();
    const res = await post('/api/orders', {
      productId: 32072,
      selectedWorkerId: 'worker_1001',
      contact: {
        wechatName: 'TestUser',
        gameName: 'A',
        gameId: '1',
        remark: '',
        demand: '护航端游',
        platform: 'PC',
        mode: '烽火地带',
        serviceTime: '立即开始'
      }
    }, { token });
    expect(res.status).toBe(201);
    expect(res.body.data.dispatchType).toBe('selected_worker');
    expect(res.body.data.selectedWorkerId).toBe('worker_1001');
  });

  test('订单号格式为 DS{YYYYMMDD}{0001}', async () => {
    const token = await setupTestUser();
    const res = await post('/api/orders', {
      productId: 32072,
      contact: { wechatName: 'X', gameName: 'Y', gameId: '1' }
    }, { token });
    expect(res.status).toBe(201);
    expect(res.body.data.id).toMatch(/^DS\d{8}\d{4}$/);
  });

  test('TCM-DATA-002 订单号唯一性', async () => {
    const token = await setupTestUser();
    const id1Res = await post('/api/orders', {
      productId: 32072,
      contact: { wechatName: 'X', gameName: 'Y', gameId: '1' }
    }, { token });
    const id2Res = await post('/api/orders', {
      productId: 32072,
      contact: { wechatName: 'X', gameName: 'Y', gameId: '2' }
    }, { token });
    expect(id1Res.body.data.id).not.toBe(id2Res.body.data.id);
  });
});

describe('TCB-ORDER-LIST 订单列表', () => {
  beforeEach(() => {
    resetDb();
  });

  test('未登录返回 401', async () => {
    const res = await get('/api/orders');
    expectError(res, 401);
  });

  test('登录后返回自己的订单', async () => {
    const token = await setupTestUser();
    await post('/api/orders', {
      productId: 32072,
      contact: { wechatName: 'X', gameName: 'Y', gameId: '1' }
    }, { token });
    const res = await get('/api/orders', { token });
    expectOk(res);
    expect(Array.isArray(res.body.data)).toBe(true);
    expect(res.body.data.length).toBeGreaterThan(0);
  });

  test('按状态过滤', async () => {
    const token = await setupTestUser();
    const createRes = await post('/api/orders', {
      productId: 32072,
      contact: { wechatName: 'X', gameName: 'Y', gameId: '1' }
    }, { token });
    const orderId = createRes.body.data.id;

    await post(`/api/orders/${orderId}/status`, { status: '已取消', note: 'test' }, { token });

    const paid = await get('/api/orders?status=待支付', { token });
    expectOk(paid);
    const cancelled = await get('/api/orders?status=已取消', { token });
    expectOk(cancelled);
    expect(cancelled.body.data.some(o => o.id === orderId)).toBe(true);
  });
});

describe('TCB-ORDER-DETAIL 订单详情', () => {
  beforeEach(() => {
    resetDb();
  });

  test('TCB-ORDER-DETAIL-011 跨用户访问保护', async () => {
    const tokenA = await setupTestUser('user_A', 'openid_A');
    const tokenB = await setupTestUser('user_B', 'openid_B');
    const createRes = await post('/api/orders', {
      productId: 32072,
      contact: { wechatName: 'X', gameName: 'Y', gameId: '1' }
    }, { token: tokenA });
    const orderId = createRes.body.data.id;

    const res = await get(`/api/orders/${orderId}`, { token: tokenB });
    expectError(res, 403, '无权查看该订单');
  });

  test('订单详情含完整字段', async () => {
    const token = await setupTestUser();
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
    const res = await get(`/api/orders/${orderId}`, { token });
    expectOk(res);
    expect(res.body.data.id).toBe(orderId);
    expect(res.body.data.contact).toBeDefined();
    expect(res.body.data.contact.wechatName).toBe('Test');
    expect(res.body.data.logs).toBeDefined();
    expect(Array.isArray(res.body.data.logs)).toBe(true);
  });
});

describe('TCM-API-003 订单状态机（用户端）', () => {
  beforeEach(() => {
    resetDb();
  });

  test('待支付 → 已取消（用户取消）', async () => {
    const token = await setupTestUser();
    const createRes = await post('/api/orders', {
      productId: 32072,
      contact: { wechatName: 'X', gameName: 'Y', gameId: '1' }
    }, { token });
    const orderId = createRes.body.data.id;

    const res = await post(`/api/orders/${orderId}/status`, { status: '已取消' }, { token });
    expectOk(res);
    expect(res.body.data.status).toBe('已取消');
  });

  test('非待支付订单用户不能取消', async () => {
    const token = await setupTestUser();
    const createRes = await post('/api/orders', {
      productId: 32072,
      contact: { wechatName: 'X', gameName: 'Y', gameId: '1' }
    }, { token });
    const orderId = createRes.body.data.id;

    const seed = JSON.parse(JSON.stringify(getDb()));
    const order = seed.orders.find(o => o.id === orderId);
    order.status = '服务中';
    fs.writeFileSync(global.__TEST_PATHS__.dbFile, JSON.stringify(seed, null, 2));

    const res = await post(`/api/orders/${orderId}/status`, { status: '已取消' }, { token });
    expect(res.status).toBe(400);
  });

  test('待支付 → 已完成被拒绝（仅待确认可完成）', async () => {
    const token = await setupTestUser();
    const createRes = await post('/api/orders', {
      productId: 32072,
      contact: { wechatName: 'X', gameName: 'Y', gameId: '1' }
    }, { token });
    const orderId = createRes.body.data.id;

    const res = await post(`/api/orders/${orderId}/status`, { status: '已完成' }, { token });
    expect(res.status).toBe(400);
  });

  test('待确认 → 已完成（用户确认完成）', async () => {
    const token = await setupTestUser();
    const createRes = await post('/api/orders', {
      productId: 32072,
      contact: { wechatName: 'X', gameName: 'Y', gameId: '1' }
    }, { token });
    const orderId = createRes.body.data.id;

    const seed = JSON.parse(JSON.stringify(getDb()));
    const order = seed.orders.find(o => o.id === orderId);
    order.status = '待确认';
    fs.writeFileSync(global.__TEST_PATHS__.dbFile, JSON.stringify(seed, null, 2));

    const res = await post(`/api/orders/${orderId}/status`, { status: '已完成' }, { token });
    expectOk(res);
    expect(res.body.data.status).toBe('已完成');
  });

  test('已完成 → 售后中（用户申请售后）', async () => {
    const token = await setupTestUser();
    const createRes = await post('/api/orders', {
      productId: 32072,
      contact: { wechatName: 'X', gameName: 'Y', gameId: '1' }
    }, { token });
    const orderId = createRes.body.data.id;

    const seed = JSON.parse(JSON.stringify(getDb()));
    const order = seed.orders.find(o => o.id === orderId);
    order.status = '已完成';
    fs.writeFileSync(global.__TEST_PATHS__.dbFile, JSON.stringify(seed, null, 2));

    const res = await post(`/api/orders/${orderId}/status`, { status: '售后中' }, { token });
    expectOk(res);
    expect(res.body.data.status).toBe('售后中');
  });

  test('非法状态返回 400', async () => {
    const token = await setupTestUser();
    const createRes = await post('/api/orders', {
      productId: 32072,
      contact: { wechatName: 'X', gameName: 'Y', gameId: '1' }
    }, { token });
    const orderId = createRes.body.data.id;

    const res = await post(`/api/orders/${orderId}/status`, { status: '非法状态' }, { token });
    expectError(res, 400, '该状态不支持用户端操作');
  });
});
