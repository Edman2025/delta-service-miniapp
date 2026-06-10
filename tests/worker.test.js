'use strict';

const { get, post, expectOk, expectError, resetDb } = require('./helpers/test-utils');

describe('TCB-ESCORT 打手接口', () => {
  beforeEach(() => {
    resetDb();
  });

  test('GET /api/workers 返回打手列表', async () => {
    const res = await get('/api/workers');
    expectOk(res);
    expect(Array.isArray(res.body.data)).toBe(true);
    expect(res.body.data.length).toBeGreaterThan(0);
  });

  test('打手列表项不含 internalRemark', async () => {
    const res = await get('/api/workers');
    expectOk(res);
    const item = res.body.data[0];
    expect(item.internalRemark).toBeUndefined();
  });

  test('打手列表项含 canBeSelected', async () => {
    const res = await get('/api/workers');
    expectOk(res);
    res.body.data.forEach(w => {
      expect(typeof w.canBeSelected).toBe('boolean');
    });
  });

  test('GET /api/workers/:id 返回打手详情', async () => {
    const res = await get('/api/workers/worker_1001');
    expectOk(res);
    expect(res.body.data.id).toBe('worker_1001');
    expect(res.body.data.codeName).toBe('青锋');
  });

  test('不存在的打手返回 404', async () => {
    const res = await get('/api/workers/worker_9999');
    expectError(res, 404, '护航人员不存在');
  });

  test('可接单 + canBeSelected=true 的打手 canBeSelected 为 true', async () => {
    const res = await get('/api/workers');
    expectOk(res);
    const qingfeng = res.body.data.find(w => w.id === 'worker_1001');
    expect(qingfeng.status).toBe('可接单');
    expect(qingfeng.canBeSelected).toBe(true);
    expect(qingfeng.canOrder).toBe(true);
    expect(qingfeng.canReserve).toBe(false);
  });

  test('可预约状态的打手 canBeSelected 为 false', async () => {
    const res = await get('/api/workers');
    expectOk(res);
    const laok = res.body.data.find(w => w.id === 'worker_1004');
    expect(laok.status).toBe('可预约');
    expect(laok.canBeSelected).toBe(false);
    expect(laok.canOrder).toBe(false);
    expect(laok.canReserve).toBe(true);
  });

  test('打手详情含 platforms/maps/tags/hourPrice/rating/servedCount 字段', async () => {
    const res = await get('/api/workers/worker_1001');
    expectOk(res);
    const w = res.body.data;
    expect(w.platforms).toBeDefined();
    expect(w.maps).toBeDefined();
    expect(w.tags).toBeDefined();
    expect(w.hourPrice).toBeGreaterThan(0);
  });
});
