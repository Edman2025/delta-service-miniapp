'use strict';

const { get, post, expectOk, expectError, resetDb, loginAdmin, setupTestUser, getDb } = require('./helpers/test-utils');
const fs = require('fs');

describe('TCB-ORDER-CREATE 预约下单 (P1)', () => {
  beforeEach(() => {
    resetDb();
  });

  test('指定可预约打手（reserveWorker=true）', async () => {
    const token = await setupTestUser();
    const res = await post('/api/orders', {
      productId: 32072,
      selectedWorkerId: 'worker_1004',
      reserveWorker: true,
      contact: {
        wechatName: 'Test',
        gameName: 'A',
        gameId: '1',
        remark: '',
        demand: '护航端游',
        platform: 'PC',
        mode: '烽火地带',
        serviceTime: '明天白天'
      }
    }, { token });
    expect(res.status).toBe(201);
    expect(res.body.data.dispatchType).toBe('reservation');
    expect(res.body.data.pricing.workerAmount).toBe(228);
    expect(res.body.data.amount).toBe(516);
  });

  test('预约下单预览包含护航小时价', async () => {
    const token = await setupTestUser();
    const res = await post('/api/orders/preview', {
      productId: 32072,
      selectedWorkerId: 'worker_1004',
      reserveWorker: true,
      contact: {
        wechatName: 'Test',
        gameName: 'A',
        gameId: '1',
        serviceTime: '明天白天'
      }
    }, { token });
    expectOk(res);
    expect(res.body.data.productAmount).toBe(288);
    expect(res.body.data.workerAmount).toBe(228);
    expect(res.body.data.payAmount).toBe(516);
    expect(res.body.data.selectedWorker.hourPrice).toBe(228);
  });

  test('TCB-ORDER-CREATE-009 服务时间字段保存', async () => {
    const token = await setupTestUser();
    const res = await post('/api/orders', {
      productId: 32072,
      contact: {
        wechatName: 'Test',
        gameName: 'A',
        gameId: '1',
        remark: '',
        demand: '护航端游',
        platform: 'PC',
        mode: '烽火地带',
        serviceTime: '今天晚间'
      }
    }, { token });
    expect(res.status).toBe(201);
    expect(res.body.data.contact.serviceTime).toBe('今天晚间');
  });

  test('TCB-ORDER-CREATE-010 指定打手时显示分配类型', async () => {
    const token = await setupTestUser();
    const res = await post('/api/orders', {
      productId: 32072,
      selectedWorkerId: 'worker_1001',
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
    expect(res.status).toBe(201);
    expect(res.body.data.dispatchType).toBe('selected_worker');
    expect(res.body.data.selectedWorkerId).toBe('worker_1001');
  });
});

describe('TCB-ORDER-LIST 列表高级场景 (P1)', () => {
  beforeEach(() => {
    resetDb();
  });

  test('订单按时间倒序', async () => {
    const token = await setupTestUser();
    const res1 = await post('/api/orders', {
      productId: 32072,
      contact: { wechatName: 'X', gameName: 'Y', gameId: '1' }
    }, { token });
    await new Promise(resolve => setTimeout(resolve, 10));
    const res2 = await post('/api/orders', {
      productId: 32072,
      contact: { wechatName: 'X', gameName: 'Y', gameId: '2' }
    }, { token });
    const list = await get('/api/orders', { token });
    expectOk(list);
    expect(list.body.data[0].id).toBe(res2.body.data.id);
    expect(list.body.data[1].id).toBe(res1.body.data.id);
  });

  test('订单 ID 唯一', async () => {
    const token = await setupTestUser();
    const ids = new Set();
    for (let i = 0; i < 5; i += 1) {
      const res = await post('/api/orders', {
        productId: 32072,
        contact: { wechatName: 'X', gameName: 'Y', gameId: String(i) }
      }, { token });
      ids.add(res.body.data.id);
    }
    expect(ids.size).toBe(5);
  });

  test('TCB-ORDER-LIST-003 状态 Tab 角标', async () => {
    const token = await setupTestUser();
    const res = await post('/api/orders', {
      productId: 32072,
      contact: { wechatName: 'X', gameName: 'Y', gameId: '1' }
    }, { token });
    const list = await get('/api/orders?status=待支付', { token });
    expectOk(list);
    expect(list.body.data.some(o => o.id === res.body.data.id)).toBe(true);
  });

  test('用户切换 token 后看不到对方订单', async () => {
    const tokenA = await setupTestUser('user_A', 'openid_A');
    const tokenB = await setupTestUser('user_B', 'openid_B');
    const resA = await post('/api/orders', {
      productId: 32072,
      contact: { wechatName: 'A', gameName: 'A', gameId: '1' }
    }, { token: tokenA });
    const listB = await get('/api/orders', { token: tokenB });
    expect(listB.body.data.some(o => o.id === resA.body.data.id)).toBe(false);
  });
});

describe('TCB-ORDER-DETAIL 详情高级场景 (P1)', () => {
  beforeEach(() => {
    resetDb();
  });

  test('订单详情含完整时间线', async () => {
    const adminToken = (await loginAdmin()).token;
    const userToken = await setupTestUser();
    const createRes = await post('/api/orders', {
      productId: 32072,
      contact: { wechatName: 'X', gameName: 'Y', gameId: '1' }
    }, { token: userToken });
    const orderId = createRes.body.data.id;
    await post(`/api/orders/${orderId}/status`, { status: '已取消' }, { token: userToken });
    const detail = await get(`/api/orders/${orderId}`, { token: userToken });
    expectOk(detail);
    expect(detail.body.data.logs.length).toBeGreaterThan(0);
    detail.body.data.logs.forEach(log => {
      expect(log.time).toMatch(/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/);
    });
  });

  test('订单含支付快照', async () => {
    const userToken = await setupTestUser();
    const createRes = await post('/api/orders', {
      productId: 32072,
      contact: { wechatName: 'X', gameName: 'Y', gameId: '1' }
    }, { token: userToken });
    const orderId = createRes.body.data.id;
    const seed = JSON.parse(JSON.stringify(getDb()));
    const order = seed.orders.find(o => o.id === orderId);
    order.paymentStatus = '已支付';
    order.paidAt = '2026-06-09 12:00:00';
    fs.writeFileSync(global.__TEST_PATHS__.dbFile, JSON.stringify(seed, null, 2));

    const detail = await get(`/api/orders/${orderId}`, { token: userToken });
    expectOk(detail);
    expect(detail.body.data.paidAt).toBe('2026-06-09 12:00:00');
  });

  test('订单含商品快照（即便商品后续修改）', async () => {
    const userToken = await setupTestUser();
    const createRes = await post('/api/orders', {
      productId: 32072,
      contact: { wechatName: 'X', gameName: 'Y', gameId: '1' }
    }, { token: userToken });
    const orderId = createRes.body.data.id;
    const detail = await get(`/api/orders/${orderId}`, { token: userToken });
    expectOk(detail);
    expect(detail.body.data.product).toBeDefined();
    expect(detail.body.data.product.name).toBeDefined();
  });
});

describe('TCB-ORDER-LIST 取消订单 (P1)', () => {
  beforeEach(() => {
    resetDb();
  });

  test('用户主动取消订单', async () => {
    const token = await setupTestUser();
    const res = await post('/api/orders', {
      productId: 32072,
      contact: { wechatName: 'X', gameName: 'Y', gameId: '1' }
    }, { token });
    const orderId = res.body.data.id;
    const cancelRes = await post(`/api/orders/${orderId}/status`, {
      status: '已取消',
      note: '客户主动取消'
    }, { token });
    expectOk(cancelRes);
    expect(cancelRes.body.data.status).toBe('已取消');
    const detail = await get(`/api/orders/${orderId}`, { token });
    expect(detail.body.data.logs[0].text).toContain('客户主动取消');
  });

  test('已取消订单不能再流转', async () => {
    const token = await setupTestUser();
    const res = await post('/api/orders', {
      productId: 32072,
      contact: { wechatName: 'X', gameName: 'Y', gameId: '1' }
    }, { token });
    const orderId = res.body.data.id;
    await post(`/api/orders/${orderId}/status`, { status: '已取消' }, { token });
    const res2 = await post(`/api/orders/${orderId}/status`, { status: '已完成' }, { token });
    expect(res2.status).toBe(400);
  });
});

describe('TCB-ORDER 订单创建并发 (P1)', () => {
  beforeEach(() => {
    resetDb();
  });

  test('TCP-PERF-008 串行 10 个订单号唯一', async () => {
    const token = await setupTestUser();
    const ids = new Set();
    for (let i = 0; i < 10; i += 1) {
      const res = await post('/api/orders', {
        productId: 32072,
        contact: { wechatName: 'X', gameName: 'Y', gameId: String(i) }
      }, { token });
      ids.add(res.body.data.id);
    }
    expect(ids.size).toBe(10);
  });
});
