'use strict';

const { get, post, put, expectOk, expectError, resetDb, loginAdmin, makeAdminToken, setupTestUser, getDb } = require('./helpers/test-utils');
const fs = require('fs');

describe('TCA-LOG-001/002 日志列表与分页', () => {
  let adminToken;

  beforeEach(async () => {
    resetDb();
    const admin = await loginAdmin();
    adminToken = admin.token;

    const seed = JSON.parse(JSON.stringify(getDb()));
    for (let i = 0; i < 50; i += 1) {
      seed.operationLogs.unshift({
        id: `LOG${Date.now()}_${i}`,
        actor: 'test',
        action: 'test_action',
        targetType: 'order',
        targetId: `T${i}`,
        detail: `test log ${i}`,
        createdAt: '2026-06-09 12:00:00'
      });
    }
    fs.writeFileSync(global.__TEST_PATHS__.dbFile, JSON.stringify(seed, null, 2));
  });

  test('GET /api/admin/logs 返回日志', async () => {
    const res = await get('/api/admin/logs', { token: adminToken });
    expectOk(res);
    expect(Array.isArray(res.body.data)).toBe(true);
  });

  test('TCA-LOG-002 分页 limit=10', async () => {
    const res = await get('/api/admin/logs?limit=10&page=1', { token: adminToken });
    expectOk(res);
    expect(res.body.data.length).toBeLessThanOrEqual(10);
    expect(res.body.meta.page).toBe(1);
    expect(res.body.meta.limit).toBe(10);
  });

  test('TCA-LOG-009 limit=0 使用默认值', async () => {
    const res = await get('/api/admin/logs?limit=0', { token: adminToken });
    expectOk(res);
    expect(res.body.meta.limit).toBeGreaterThan(0);
  });

  test('TCA-LOG-012 limit 超大限制为 500', async () => {
    const res = await get('/api/admin/logs?limit=99999', { token: adminToken });
    expectOk(res);
    expect(res.body.meta.limit).toBeLessThanOrEqual(500);
  });

  test('TCA-LOG-012 page 超出返回空数组', async () => {
    const res = await get('/api/admin/logs?page=99999&limit=10', { token: adminToken });
    expectOk(res);
    expect(res.body.data).toEqual([]);
  });
});

describe('TCA-LOG-003 关键词搜索', () => {
  let adminToken;

  beforeEach(async () => {
    resetDb();
    const admin = await loginAdmin();
    adminToken = admin.token;

    const seed = JSON.parse(JSON.stringify(getDb()));
    seed.operationLogs.unshift({
      id: 'LOG_KEYWORD_001',
      actor: 'admin_xxx',
      action: 'update_product',
      targetType: 'product',
      targetId: 'P001',
      detail: '修改商品价格',
      createdAt: '2026-06-09 12:00:00'
    });
    fs.writeFileSync(global.__TEST_PATHS__.dbFile, JSON.stringify(seed, null, 2));
  });

  test('按 actor 搜索', async () => {
    const res = await get('/api/admin/logs?keyword=admin_xxx', { token: adminToken });
    expectOk(res);
    expect(res.body.data.some(l => l.actor === 'admin_xxx')).toBe(true);
  });

  test('按 action 搜索', async () => {
    const res = await get('/api/admin/logs?keyword=update_product', { token: adminToken });
    expectOk(res);
    expect(res.body.data.some(l => l.action === 'update_product')).toBe(true);
  });

  test('按 detail 搜索', async () => {
    const res = await get('/api/admin/logs?keyword=修改商品', { token: adminToken });
    expectOk(res);
    expect(res.body.data.length).toBeGreaterThan(0);
  });

  test('TCM-DATA-007 时间格式 YYYY-MM-DD HH:mm:ss', async () => {
    const res = await get('/api/admin/logs', { token: adminToken });
    expectOk(res);
    const log = res.body.data.find(l => l.id === 'LOG_KEYWORD_001');
    expect(log.createdAt).toMatch(/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/);
  });
});

describe('TCA-LOG-006 时间范围', () => {
  let adminToken;

  beforeEach(async () => {
    resetDb();
    const admin = await loginAdmin();
    adminToken = admin.token;
  });

  test('from + to 过滤', async () => {
    const res = await get('/api/admin/logs?fromAt=2026-06-01T00:00:00&toAt=2026-06-30T23:59:59', { token: adminToken });
    expectOk(res);
    expect(Array.isArray(res.body.data)).toBe(true);
  });
});

describe('TCA-LOG-011 日志权限', () => {
  beforeEach(() => {
    resetDb();
  });

  test('无 token 返回 401', async () => {
    const res = await get('/api/admin/logs');
    expectError(res, 401);
  });

  test('派单员无 logs:read 权限 → 403', async () => {
    const dispatchToken = makeAdminToken({
      id: 'admin_dispatch',
      username: 'dispatcher',
      role: '派单员',
      permissions: ['dashboard:read', 'orders:read', 'orders:write', 'workers:read']
    });
    const res = await get('/api/admin/logs', { token: dispatchToken });
    expectError(res, 403);
  });
});
