'use strict';

const { get, put, post, expectOk, expectError, resetDb, loginAdmin, makeAdminToken, getDb } = require('./helpers/test-utils');
const fs = require('fs');

describe('TCA-WORKER-008 后台打手编辑 (P1)', () => {
  let adminToken;

  beforeEach(async () => {
    resetDb();
    const admin = await loginAdmin();
    adminToken = admin.token;
  });

  test('GET /api/admin/workers 列出所有打手', async () => {
    const res = await get('/api/admin/workers', { token: adminToken });
    expectOk(res);
    expect(Array.isArray(res.body.data)).toBe(true);
    expect(res.body.data.length).toBeGreaterThan(0);
  });

  test('TCA-WORKER-003 状态改为可预约', async () => {
    const res = await put('/api/admin/workers/worker_1001', {
      status: '可预约',
      canBeSelected: false
    }, { token: adminToken });
    expectOk(res);
    expect(res.body.data.status).toBe('可预约');
    expect(res.body.data.canBeSelected).toBe(false);
  });

  test('TCA-WORKER-004 上架/下架切换', async () => {
    const res1 = await put('/api/admin/workers/worker_1001', {
      canBeSelected: false
    }, { token: adminToken });
    expectOk(res1);
    expect(res1.body.data.canBeSelected).toBe(false);

    const res2 = await put('/api/admin/workers/worker_1001', {
      canBeSelected: true
    }, { token: adminToken });
    expectOk(res2);
    expect(res2.body.data.canBeSelected).toBe(true);
  });

  test('TCA-WORKER-005 时薪更新', async () => {
    const res = await put('/api/admin/workers/worker_1001', {
      hourPrice: 999
    }, { token: adminToken });
    expectOk(res);
    expect(res.body.data.hourPrice).toBe(999);
  });

  test('更新 tags 列表', async () => {
    const res = await put('/api/admin/workers/worker_1001', {
      tags: ['控场', '教学', '打金']
    }, { token: adminToken });
    expectOk(res);
    expect(res.body.data.tags).toEqual(['控场', '教学', '打金']);
  });

  test('更新 internalRemark 后可见', async () => {
    const res = await put('/api/admin/workers/worker_1001', {
      internalRemark: 'VIP 客户优先'
    }, { token: adminToken });
    expectOk(res);
    expect(res.body.data.internalRemark).toBe('VIP 客户优先');
  });

  test('不存在的 workerId 返回 404', async () => {
    const res = await put('/api/admin/workers/worker_99999', {
      hourPrice: 100
    }, { token: adminToken });
    expectError(res, 404, '服务人员不存在');
  });

  test('不能修改 id 字段', async () => {
    const res = await put('/api/admin/workers/worker_1001', {
      id: 'hacked_id'
    }, { token: adminToken });
    expectOk(res);
    expect(res.body.data.id).toBe('worker_1001');
  });

  test('更新平台/地图/服务类型', async () => {
    const res = await put('/api/admin/workers/worker_1001', {
      platforms: ['端游', '手游'],
      maps: ['航天基地', '巴克什'],
      serviceTypes: ['护航', '教学']
    }, { token: adminToken });
    expectOk(res);
    expect(res.body.data.platforms).toEqual(['端游', '手游']);
    expect(res.body.data.maps).toEqual(['航天基地', '巴克什']);
    expect(res.body.data.serviceTypes).toEqual(['护航', '教学']);
  });

  test('更新 updatedAt 字段', async () => {
    const before = getDb().workers.find(w => w.id === 'worker_1001').updatedAt;
    await new Promise(resolve => setTimeout(resolve, 10));
    const res = await put('/api/admin/workers/worker_1001', {
      hourPrice: 200
    }, { token: adminToken });
    expectOk(res);
    expect(res.body.data.updatedAt).not.toBe(before);
  });

  test('需要 workers:write 权限', async () => {
    const noPermToken = makeAdminToken({
      id: 'admin_no_perm',
      username: 'no_perm',
      role: '派单员',
      permissions: ['dashboard:read', 'orders:read', 'orders:write']
    });
    const res = await put('/api/admin/workers/worker_1001', {
      hourPrice: 100
    }, { token: noPermToken });
    expectError(res, 403);
  });
});

describe('TCA-WORKER 创建新打手 (P1)', () => {
  let adminToken;

  beforeEach(async () => {
    resetDb();
    const admin = await loginAdmin();
    adminToken = admin.token;
  });

  test('创建新打手成功', async () => {
    const res = await post('/api/admin/workers', {
      codeName: '测试护航',
      level: 'S级',
      status: '可接单',
      canBeSelected: true,
      hourPrice: 188,
      platforms: ['端游'],
      maps: ['全地图'],
      serviceTypes: ['护航'],
      tags: ['控场'],
      intro: '测试简介'
    }, { token: adminToken });
    expect(res.status).toBe(201);
    expect(res.body.data.codeName).toBe('测试护航');
    expect(res.body.data.level).toBe('S级');
    expect(res.body.data.id).toBeDefined();
  });

  test('缺 codeName 返回 400', async () => {
    const res = await post('/api/admin/workers', {
      level: 'A级'
    }, { token: adminToken });
    expectError(res, 400, '打手代号不能为空');
  });

  test('创建时默认 canBeSelected=false（安全）', async () => {
    const res = await post('/api/admin/workers', {
      codeName: '默认下架',
      level: 'A级'
    }, { token: adminToken });
    expect(res.status).toBe(201);
    expect(res.body.data.canBeSelected).toBe(false);
  });

  test('创建后立即可在列表看到', async () => {
    await post('/api/admin/workers', {
      codeName: '新建护航',
      level: 'A级',
      canBeSelected: true
    }, { token: adminToken });
    const list = await get('/api/admin/workers', { token: adminToken });
    expectOk(list);
    const created = list.body.data.find(w => w.codeName === '新建护航');
    expect(created).toBeDefined();
  });
});
