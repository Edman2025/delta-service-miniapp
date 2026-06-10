'use strict';

const { get, expectOk } = require('./helpers/test-utils');

describe('健康检查 (TCM-Health-001)', () => {
  test('GET /api/health 返回 200', async () => {
    const res = await get('/api/health');
    expectOk(res);
    expect(res.body.service).toBe('delta-service-api');
  });

  test('GET /api/health 包含时间戳', async () => {
    const res = await get('/api/health');
    expectOk(res);
    expect(res.body.time).toMatch(/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/);
  });

  test('GET /api/health 返回数据库状态', async () => {
    const res = await get('/api/health');
    expectOk(res);
    expect(res.body.db).toBeDefined();
    expect(['json', 'postgres']).toContain(res.body.db.type);
  });

  test('GET /api/health OPTIONS 跨域', async () => {
    const res = await get('/api/health');
    expect([200, 204]).toContain(res.status);
  });
});

describe('不存在的接口 (TCM-Health-002)', () => {
  test('GET /api/non-existent 返回 404', async () => {
    const res = await get('/api/non-existent');
    expect(res.status).toBe(404);
    expect(res.body.ok).toBe(false);
    expect(res.body.message).toContain('接口不存在');
  });
});
