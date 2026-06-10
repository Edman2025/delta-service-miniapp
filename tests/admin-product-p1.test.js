'use strict';

const { get, put, post, expectOk, expectError, resetDb, loginAdmin, makeAdminToken, getDb } = require('./helpers/test-utils');
const fs = require('fs');

describe('TCA-PROD 后台商品编辑 (P1)', () => {
  let adminToken;

  beforeEach(async () => {
    resetDb();
    const admin = await loginAdmin();
    adminToken = admin.token;
  });

  test('GET /api/admin/products 列出所有商品', async () => {
    const res = await get('/api/admin/products', { token: adminToken });
    expectOk(res);
    expect(Array.isArray(res.body.data)).toBe(true);
    expect(res.body.data.length).toBeGreaterThan(0);
  });

  test('TCA-PROD-004 修改商品价格', async () => {
    const list = await get('/api/admin/products', { token: adminToken });
    const pid = list.body.data[0].id;
    const res = await put(`/api/admin/products/${pid}`, {
      price: 999
    }, { token: adminToken });
    expectOk(res);
    expect(res.body.data.price).toBe(999);
  });

  test('TCA-PROD-003 上下架切换', async () => {
    const list = await get('/api/admin/products', { token: adminToken });
    const pid = list.body.data[0].id;
    const res1 = await put(`/api/admin/products/${pid}`, {
      status: '下架'
    }, { token: adminToken });
    expectOk(res1);
    expect(res1.body.data.status).toBe('下架');

    const res2 = await put(`/api/admin/products/${pid}`, {
      status: '上架'
    }, { token: adminToken });
    expectOk(res2);
    expect(res2.body.data.status).toBe('上架');
  });

  test('TCA-PROD-005 修改商品图片', async () => {
    const list = await get('/api/admin/products', { token: adminToken });
    const pid = list.body.data[0].id;
    const res = await put(`/api/admin/products/${pid}`, {
      image: 'https://example.com/new-image.png'
    }, { token: adminToken });
    expectOk(res);
    expect(res.body.data.image).toBe('https://example.com/new-image.png');
  });

  test('TCA-PROD-006 不存在的商品返回 404', async () => {
    const res = await put('/api/admin/products/99999', {
      price: 100
    }, { token: adminToken });
    expectError(res, 404, '商品不存在');
  });

  test('不能修改商品 id', async () => {
    const list = await get('/api/admin/products', { token: adminToken });
    const pid = list.body.data[0].id;
    const res = await put(`/api/admin/products/${pid}`, {
      id: 'hacked'
    }, { token: adminToken });
    expectOk(res);
    expect(res.body.data.id).toBe(pid);
  });

  test('修改服务范围/装备要求/风险规则', async () => {
    const list = await get('/api/admin/products', { token: adminToken });
    const pid = list.body.data[0].id;
    const res = await put(`/api/admin/products/${pid}`, {
      serviceScope: '全地图，含大战场',
      requirement: '需要游戏时长 100+ 小时',
      riskRule: '可能出现违规处罚',
      refundRule: '未开始可全额退款',
      afterSaleRule: '24h 内处理'
    }, { token: adminToken });
    expectOk(res);
    expect(res.body.data.serviceScope).toBe('全地图，含大战场');
    expect(res.body.data.requirement).toBe('需要游戏时长 100+ 小时');
    expect(res.body.data.riskRule).toBe('可能出现违规处罚');
  });

  test('修改销量字段', async () => {
    const list = await get('/api/admin/products', { token: adminToken });
    const pid = list.body.data[0].id;
    const res = await put(`/api/admin/products/${pid}`, {
      sales: 99999
    }, { token: adminToken });
    expectOk(res);
    expect(res.body.data.sales).toBe(99999);
  });

  test('需要 products:write 权限', async () => {
    const list = await get('/api/admin/products', { token: adminToken });
    const pid = list.body.data[0].id;
    const noPermToken = makeAdminToken({
      id: 'admin_no_perm',
      username: 'no_perm',
      role: '派单员',
      permissions: ['dashboard:read', 'orders:read']
    });
    const res = await put(`/api/admin/products/${pid}`, {
      price: 100
    }, { token: noPermToken });
    expectError(res, 403);
  });
});

describe('TCA-PROD 创建新商品 (P1)', () => {
  let adminToken;

  beforeEach(async () => {
    resetDb();
    const admin = await loginAdmin();
    adminToken = admin.token;
  });

  test('创建新商品成功', async () => {
    const res = await post('/api/admin/products', {
      name: '新测试商品',
      type: '护航',
      platform: '端游',
      price: 199,
      serviceScope: '航天基地',
      requirement: '高配电脑',
      riskRule: '无风险'
    }, { token: adminToken });
    expect(res.status).toBe(201);
    expect(res.body.data.name).toBe('新测试商品');
    expect(res.body.data.price).toBe(199);
  });

  test('创建商品时默认 status=下架（安全）', async () => {
    const res = await post('/api/admin/products', {
      name: '默认下架商品',
      price: 100
    }, { token: adminToken });
    expect(res.status).toBe(201);
    expect(res.body.data.status).toBe('下架');
  });

  test('创建后出现在列表', async () => {
    await post('/api/admin/products', {
      name: '新建商品',
      price: 100,
      status: '上架'
    }, { token: adminToken });
    const list = await get('/api/admin/products', { token: adminToken });
    expect(list.body.data.some(p => p.name === '新建商品')).toBe(true);
  });

  test('创建商品时 tags 自动生成', async () => {
    const res = await post('/api/admin/products', {
      name: '测试',
      type: '护航',
      platform: '端游',
      price: 100
    }, { token: adminToken });
    expect(res.status).toBe(201);
    expect(Array.isArray(res.body.data.tags)).toBe(true);
  });
});

describe('TCA-PROD 商品图片更新后前端立即可见 (P1)', () => {
  let adminToken;

  beforeEach(async () => {
    resetDb();
    const admin = await loginAdmin();
    adminToken = admin.token;
  });

  test('后台改图 → 前台商品列表可见', async () => {
    const list = await get('/api/admin/products', { token: adminToken });
    const pid = list.body.data[0].id;
    await put(`/api/admin/products/${pid}`, {
      image: 'https://cdn.example.com/new-image.png'
    }, { token: adminToken });
    const publicList = await get('/api/products');
    expectOk(publicList);
    const updated = publicList.body.data.find(p => p.id === pid);
    expect(updated).toBeDefined();
    expect(updated.image).toBe('https://cdn.example.com/new-image.png');
  });
});
