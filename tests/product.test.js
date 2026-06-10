'use strict';

const { get, expectOk, expectError, resetDb } = require('./helpers/test-utils');

describe('TCB-PROD 商品接口', () => {
  beforeEach(() => {
    resetDb();
  });

  test('GET /api/products 返回上架商品列表', async () => {
    const res = await get('/api/products');
    expectOk(res);
    expect(Array.isArray(res.body.data)).toBe(true);
    expect(res.body.data.length).toBeGreaterThan(0);
  });

  test('下架商品不返回', async () => {
    const seedModule = require('path').join(global.__TEST_PATHS__.repoRoot, 'server', 'src', 'seed');
    const { seedData } = require(seedModule);
    const custom = JSON.parse(JSON.stringify(seedData));
    custom.products[0].status = '下架';
    const fs = require('fs');
    fs.writeFileSync(global.__TEST_PATHS__.dbFile, JSON.stringify(custom, null, 2));

    const res = await get('/api/products');
    expectOk(res);
    const ids = res.body.data.map(p => p.id);
    expect(ids).not.toContain(custom.products[0].id);
  });

  test('GET /api/products/:id 返回商品详情', async () => {
    const res = await get('/api/products/32072');
    expectOk(res);
    expect(res.body.data.id).toBe(32072);
    expect(res.body.data.name).toBeDefined();
    expect(res.body.data.price).toBeGreaterThan(0);
  });

  test('TCB-PROD-007 不存在的商品返回 404', async () => {
    const res = await get('/api/products/99999');
    expectError(res, 404, '商品不存在');
  });

  test('商品详情含 serviceScope / requirement / riskRule 字段', async () => {
    const res = await get('/api/products/32072');
    expectOk(res);
    expect(res.body.data.serviceScope).toBeDefined();
    expect(res.body.data.requirement).toBeDefined();
    expect(res.body.data.riskRule).toBeDefined();
  });

  test('GET /api/products 不需要登录', async () => {
    const res = await get('/api/products');
    expectOk(res);
  });
});
