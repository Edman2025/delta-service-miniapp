'use strict';

const { post, get, put, expectOk, expectError, resetDb, loginAdmin, makeAdminToken, getDb } = require('./helpers/test-utils');
const fs = require('fs');

describe('TCA-LOGIN 后台登录', () => {
  beforeEach(() => {
    resetDb();
  });

  test('TCA-LOGIN-001 正确账号密码登录成功', async () => {
    const res = await post('/api/admin/login', {
      username: 'testadmin',
      password: 'testadminpassword123'
    });
    expectOk(res);
    expect(res.body.data.token).toBeDefined();
    expect(res.body.data.user.username).toBe('testadmin');
    expect(res.body.data.user.role).toBe('超级管理员');
  });

  test('TCA-LOGIN-003 错误密码返回 401', async () => {
    const res = await post('/api/admin/login', {
      username: 'testadmin',
      password: 'wrong-password'
    });
    expectError(res, 401, '账号或密码错误');
  });

  test('TCA-LOGIN-003 不存在的账号返回 401', async () => {
    const res = await post('/api/admin/login', {
      username: 'nonexistent',
      password: 'any'
    });
    expectError(res, 401, '账号或密码错误');
  });

  test('TCA-LOGIN-006 无 token 访问 /api/admin/me 返回 401', async () => {
    const res = await get('/api/admin/me');
    expectError(res, 401, '后台登录已失效');
  });

  test('TCA-LOGIN-002 GET /api/admin/me 返回当前用户信息', async () => {
    const admin = await loginAdmin();
    const res = await get('/api/admin/me', { token: admin.token });
    expectOk(res);
    expect(res.body.data.role).toBe('超级管理员');
  });
});

describe('TCA-LOGIN-005 修改密码', () => {
  beforeEach(() => {
    resetDb();
  });

  test('当前密码错误返回 400', async () => {
    const admin = await loginAdmin();
    const res = await post('/api/admin/password', {
      currentPassword: 'wrong-current',
      newPassword: 'new-password-123'
    }, { token: admin.token });
    expectError(res, 400, '当前密码错误');
  });

  test('TCA-LOGIN-007 新密码 < 10 位返回 400', async () => {
    const admin = await loginAdmin();
    const res = await post('/api/admin/password', {
      currentPassword: 'testadminpassword123',
      newPassword: 'short'
    }, { token: admin.token });
    expectError(res, 400, '密码至少 10 位');
  });
});

describe('TCA-LOGIN-007/008 管理员 CRUD', () => {
  let adminToken;

  beforeEach(async () => {
    resetDb();
    const admin = await loginAdmin();
    adminToken = admin.token;
  });

  test('创建管理员成功', async () => {
    const res = await post('/api/admin/admin-users', {
      username: 'newadmin',
      role: '运营',
      password: 'newadminpassword'
    }, { token: adminToken });
    expect(res.status).toBe(201);
    expect(res.body.data.username).toBe('newadmin');
    expect(res.body.data.role).toBe('运营');
  });

  test('TCA-LOGIN-007 创建管理员密码 < 10 位返回 400', async () => {
    const res = await post('/api/admin/admin-users', {
      username: 'weak',
      role: '运营',
      password: 'short'
    }, { token: adminToken });
    expectError(res, 400, '密码至少 10 位');
  });

  test('创建重复账号返回 400', async () => {
    const res = await post('/api/admin/admin-users', {
      username: 'testadmin',
      role: '运营',
      password: 'newadminpassword'
    }, { token: adminToken });
    expectError(res, 400, '管理员账号已存在');
  });

  test('非法角色返回 400', async () => {
    const res = await post('/api/admin/admin-users', {
      username: 'badrole',
      role: '非法角色',
      password: 'goodpassword123'
    }, { token: adminToken });
    expectError(res, 400, '角色不合法');
  });

  test('GET /api/admin/admin-users 列出所有管理员', async () => {
    const res = await get('/api/admin/admin-users', { token: adminToken });
    expectOk(res);
    expect(Array.isArray(res.body.data)).toBe(true);
    expect(res.body.data.length).toBeGreaterThan(0);
  });

  test('TCA-LOGIN-008 超级管理员不能停用自己', async () => {
    const me = await get('/api/admin/me', { token: adminToken });
    const myId = me.body.data ? null : null;
    const list = await get('/api/admin/admin-users', { token: adminToken });
    const myself = list.body.data.find(u => u.username === 'testadmin');
    const res = await put(`/api/admin/admin-users/${myself.id}`, {
      enabled: false
    }, { token: adminToken });
    expectError(res, 400, '不能停用当前登录账号');
  });
});

describe('TCA-LOGIN-002 RBAC 权限', () => {
  beforeEach(() => {
    resetDb();
  });

  test('TCM-API-008 派单员不能发起退款', async () => {
    const dispatchToken = makeAdminToken({
      id: 'admin_dispatch',
      username: 'dispatcher',
      role: '派单员',
      permissions: ['dashboard:read', 'orders:read', 'orders:write', 'workers:read']
    });
    const res = await post('/api/admin/payments/PAY001/refund', { amount: 100 }, { token: dispatchToken });
    expectError(res, 403);
  });

  test('TCM-API-008 客服不能发起退款', async () => {
    const csToken = makeAdminToken({
      id: 'admin_cs',
      username: 'cs',
      role: '客服',
      permissions: ['dashboard:read', 'orders:read', 'orders:write', 'logs:read']
    });
    const res = await post('/api/admin/payments/PAY001/refund', { amount: 100 }, { token: csToken });
    expectError(res, 403);
  });

  test('TCM-API-008 财务可以发起退款', async () => {
    const financeToken = makeAdminToken({
      id: 'admin_finance',
      username: 'finance',
      role: '财务',
      permissions: ['dashboard:read', 'orders:read', 'payments:read', 'payments:write', 'logs:read']
    });
    const res = await post('/api/admin/payments/PAY001/refund', { amount: 100 }, { token: financeToken });
    expect([200, 400, 404]).toContain(res.status);
  });
});

describe('TCA-ORDER 后台订单管理', () => {
  let adminToken;

  beforeEach(async () => {
    resetDb();
    const admin = await loginAdmin();
    adminToken = admin.token;
  });

  test('GET /api/admin/orders 列出所有订单', async () => {
    const res = await get('/api/admin/orders', { token: adminToken });
    expectOk(res);
    expect(Array.isArray(res.body.data)).toBe(true);
  });

  test('按状态筛选', async () => {
    const res = await get('/api/admin/orders?status=待支付', { token: adminToken });
    expectOk(res);
  });

  test('TCA-ORDER-006 非法状态返回 400', async () => {
    const res = await post('/api/admin/orders/DS123456780001/status', { status: '非法' }, { token: adminToken });
    expect([400, 404]).toContain(res.status);
  });

  test('TCA-ORDER-009 备注非空返回 400', async () => {
    const res = await post('/api/admin/orders/DS123456780001/notes', { content: '' }, { token: adminToken });
    expect([400, 404]).toContain(res.status);
  });

  test('TCA-ORDER-011 workerId 不存在返回 404', async () => {
    const res = await post('/api/admin/orders/DS123456780001/assign', { workerId: 'worker_9999' }, { token: adminToken });
    expect([400, 404]).toContain(res.status);
  });
});

describe('TCA-DASH 数据看板', () => {
  beforeEach(() => {
    resetDb();
  });

  test('GET /api/admin/summary 返回指标', async () => {
    const admin = await loginAdmin();
    const res = await get('/api/admin/summary', { token: admin.token });
    expectOk(res);
    expect(typeof res.body.data.revenue).toBe('number');
    expect(typeof res.body.data.orderCount).toBe('number');
    expect(typeof res.body.data.pendingDispatch).toBe('number');
    expect(typeof res.body.data.afterSale).toBe('number');
    expect(typeof res.body.data.workerOnline).toBe('number');
  });

  test('无 dashboard:read 权限 → 403', async () => {
    const noPermToken = makeAdminToken({
      id: 'admin_no_perm',
      username: 'no_perm',
      role: '运营',
      permissions: ['orders:read']
    });
    const res = await get('/api/admin/summary', { token: noPermToken });
    expectError(res, 403);
  });
});
