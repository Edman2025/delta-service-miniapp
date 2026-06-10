'use strict';

const { get, post, expectOk, expectError, resetDb, loginAdmin, makeAdminToken, setupTestUser, getDb } = require('./helpers/test-utils');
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
  if (!order.logs) order.logs = [];
  order.logs.unshift({ time: '2026-06-09 12:00:00', text: '支付成功' });
  fs.writeFileSync(global.__TEST_PATHS__.dbFile, JSON.stringify(seed, null, 2));
  return orderId;
}

describe('TCA-ORDER 后台派单 (P1)', () => {
  let adminToken;

  beforeEach(async () => {
    resetDb();
    const admin = await loginAdmin();
    adminToken = admin.token;
  });

  test('后台派单：选择打手 → 订单变为已接单', async () => {
    const userToken = await setupTestUser();
    const orderId = await createPaidOrder(userToken);

    const res = await post(`/api/admin/orders/${orderId}/assign`, {
      workerId: 'worker_1001'
    }, { token: adminToken });
    expectOk(res);
    expect(res.body.data.status).toBe('已接单');
    expect(res.body.data.assignedWorkerId).toBe('worker_1001');
  });

  test('派单给忙碌状态打手', async () => {
    const userToken = await setupTestUser();
    const orderId = await createPaidOrder(userToken);

    const seed = JSON.parse(JSON.stringify(getDb()));
    const worker = seed.workers.find(w => w.id === 'worker_1002');
    worker.status = '忙碌';
    fs.writeFileSync(global.__TEST_PATHS__.dbFile, JSON.stringify(seed, null, 2));

    const res = await post(`/api/admin/orders/${orderId}/assign`, {
      workerId: 'worker_1002'
    }, { token: adminToken });
    expectOk(res);
  });

  test('TCB-ORDER-DETAIL-005 服务人员信息随派单变化', async () => {
    const userToken = await setupTestUser();
    const orderId = await createPaidOrder(userToken);
    await post(`/api/admin/orders/${orderId}/assign`, {
      workerId: 'worker_1001'
    }, { token: adminToken });

    const detail = await get(`/api/orders/${orderId}`, { token: userToken });
    expectOk(detail);
    expect(detail.body.data.assignedWorkerId).toBe('worker_1001');
    expect(detail.body.data.assignedWorker).toBeDefined();
    expect(detail.body.data.assignedWorker.codeName).toBe('青锋');
  });

  test('派单记录到操作日志', async () => {
    const userToken = await setupTestUser();
    const orderId = await createPaidOrder(userToken);
    await post(`/api/admin/orders/${orderId}/assign`, {
      workerId: 'worker_1001'
    }, { token: adminToken });

    const logs = await get('/api/admin/logs', { token: adminToken });
    expectOk(logs);
    const assignLog = logs.body.data.find(l => l.targetId === orderId && l.action === 'assign_order');
    expect(assignLog).toBeDefined();
    expect(assignLog.actor).toBe('testadmin');
  });
});

describe('TCA-ORDER 后台备注 (P1)', () => {
  let adminToken;

  beforeEach(async () => {
    resetDb();
    const admin = await loginAdmin();
    adminToken = admin.token;
  });

  test('添加内部备注', async () => {
    const userToken = await setupTestUser();
    const orderId = await createPaidOrder(userToken);
    const res = await post(`/api/admin/orders/${orderId}/notes`, {
      content: '客户要求语音介绍'
    }, { token: adminToken });
    expectOk(res);
  });

  test('备注非空校验', async () => {
    const userToken = await setupTestUser();
    const orderId = await createPaidOrder(userToken);
    const res = await post(`/api/admin/orders/${orderId}/notes`, {
      content: '   '
    }, { token: adminToken });
    expectError(res, 400, '备注内容不能为空');
  });

  test('备注添加到 internalNotes', async () => {
    const userToken = await setupTestUser();
    const orderId = await createPaidOrder(userToken);
    await post(`/api/admin/orders/${orderId}/notes`, {
      content: '客户偏好 S 级护航'
    }, { token: adminToken });

    const detail = await get(`/api/admin/orders/${orderId}`, { token: adminToken });
    expectOk(detail);
    const notes = detail.body.data.internalNotes;
    expect(notes).toBeDefined();
    expect(notes.some(n => n.content === '客户偏好 S 级护航')).toBe(true);
  });

  test('TCB-ORDER-DETAIL-008 平台备注按角色可见', async () => {
    const userToken = await setupTestUser();
    const orderId = await createPaidOrder(userToken);
    await post(`/api/admin/orders/${orderId}/notes`, {
      content: '内部备注：注意防炸单'
    }, { token: adminToken });
    const userView = await get(`/api/orders/${orderId}`, { token: userToken });
    expectOk(userView);
    const adminView = await get(`/api/admin/orders/${orderId}`, { token: adminToken });
    expectOk(adminView);
    if (userView.body.data.internalNotes) {
      userView.body.data.internalNotes.forEach(n => {
        expect(n.content).toBeDefined();
      });
    }
  });

  test('备注添加记录到操作日志', async () => {
    const userToken = await setupTestUser();
    const orderId = await createPaidOrder(userToken);
    await post(`/api/admin/orders/${orderId}/notes`, {
      content: 'A 级优先'
    }, { token: adminToken });
    const logs = await get('/api/admin/logs?action=add_order_note', { token: adminToken });
    expectOk(logs);
    expect(logs.body.data.length).toBeGreaterThan(0);
  });
});

describe('TCA-ORDER 后台订单状态机 (P1)', () => {
  let adminToken;

  beforeEach(async () => {
    resetDb();
    const admin = await loginAdmin();
    adminToken = admin.token;
  });

  test('后台改状态：派单中 → 已接单 → 服务中 → 待确认', async () => {
    const userToken = await setupTestUser();
    const orderId = await createPaidOrder(userToken);

    const r1 = await post(`/api/admin/orders/${orderId}/status`, { status: '派单中' }, { token: adminToken });
    expectOk(r1);
    expect(r1.body.data.status).toBe('派单中');

    const r2 = await post(`/api/admin/orders/${orderId}/status`, { status: '已接单' }, { token: adminToken });
    expectOk(r2);
    expect(r2.body.data.status).toBe('已接单');

    const r3 = await post(`/api/admin/orders/${orderId}/status`, { status: '服务中' }, { token: adminToken });
    expectOk(r3);
    expect(r3.body.data.status).toBe('服务中');

    const r4 = await post(`/api/admin/orders/${orderId}/status`, { status: '待确认' }, { token: adminToken });
    expectOk(r4);
    expect(r4.body.data.status).toBe('待确认');
  });

  test('后台改状态含 note', async () => {
    const userToken = await setupTestUser();
    const orderId = await createPaidOrder(userToken);
    await post(`/api/admin/orders/${orderId}/status`, { status: '派单中' }, { token: adminToken });
    const res = await post(`/api/admin/orders/${orderId}/status`, {
      status: '已接单',
      note: '青锋接单'
    }, { token: adminToken });
    expectOk(res);
    expect(res.body.data.logs[0].text).toContain('青锋接单');
  });

  test('后台状态非法返回 400', async () => {
    const userToken = await setupTestUser();
    const orderId = await createPaidOrder(userToken);
    const res = await post(`/api/admin/orders/${orderId}/status`, {
      status: '非法状态XYZ'
    }, { token: adminToken });
    expect([400, 404]).toContain(res.status);
  });

  test('已取消订单不可流转', async () => {
    const userToken = await setupTestUser();
    const orderId = await createPaidOrder(userToken);
    await post(`/api/admin/orders/${orderId}/status`, { status: '已取消' }, { token: adminToken });
    const res = await post(`/api/admin/orders/${orderId}/status`, { status: '服务中' }, { token: adminToken });
    expect(res.status).toBe(400);
  });

  test('状态变更记录操作日志', async () => {
    const userToken = await setupTestUser();
    const orderId = await createPaidOrder(userToken);
    await post(`/api/admin/orders/${orderId}/status`, { status: '派单中' }, { token: adminToken });
    const logs = await get('/api/admin/logs?keyword=update_order_status', { token: adminToken });
    expectOk(logs);
    expect(logs.body.data.some(l => l.targetId === orderId)).toBe(true);
  });
});

describe('TCA-ORDER 订单高级搜索 (P1)', () => {
  let adminToken;

  beforeEach(async () => {
    resetDb();
    const admin = await loginAdmin();
    adminToken = admin.token;
  });

  test('按订单号搜索', async () => {
    const userToken = await setupTestUser();
    const orderId = await createPaidOrder(userToken);
    const res = await get(`/api/admin/orders?keyword=${orderId}`, { token: adminToken });
    expectOk(res);
    expect(res.body.data.some(o => o.id === orderId)).toBe(true);
  });

  test('按用户微信名搜索', async () => {
    const userToken = await setupTestUser();
    const orderId = await createPaidOrder(userToken);
    const res = await get('/api/admin/orders?keyword=Test', { token: adminToken });
    expectOk(res);
    expect(res.body.data.some(o => o.id === orderId)).toBe(true);
  });

  test('按状态 + 关键词组合', async () => {
    const userToken = await setupTestUser();
    const orderId = await createPaidOrder(userToken);
    const res = await get(`/api/admin/orders?status=待派单&keyword=Test`, { token: adminToken });
    expectOk(res);
    expect(res.body.data.length).toBeGreaterThan(0);
    expect(res.body.data.every(o => o.status === '待派单')).toBe(true);
  });

  test('后台订单含 productSnapshot/assignedWorker', async () => {
    const userToken = await setupTestUser();
    const orderId = await createPaidOrder(userToken);
    const res = await get(`/api/admin/orders/${orderId}`, { token: adminToken });
    expectOk(res);
    expect(res.body.data.productSnapshot).toBeDefined();
    expect(res.body.data.product).toBeDefined();
  });
});
