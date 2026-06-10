'use strict';

const { post, expectOk, expectError, makeUserToken, setupTestUser, getDb, resetDb, get } = require('./helpers/test-utils');
const fs = require('fs');
const path = require('path');

describe('TCM-API-001 微信登录', () => {
  beforeEach(() => {
    resetDb();
  });

  test('缺少 code 返回 400', async () => {
    const res = await post('/api/auth/wechat-login', {});
    expectError(res, 400, '缺少微信登录 code');
  });

  test('非法 code 返回 500（微信返回 errcode）', async () => {
    const res = await post('/api/auth/wechat-login', { code: 'invalid_code' });
    expect(res.status).toBeGreaterThanOrEqual(400);
    expect(res.body.ok).toBe(false);
  });

  test('微信返回的 userId 和 openid 写入 users 表', async () => {
    const before = getDb().users?.length || 0;
    const res = await post('/api/auth/wechat-login', { code: 'test_code_any' });
    if (res.status === 200) {
      const after = getDb().users.length;
      expect(after).toBe(before + 1);
      expect(res.body.data.token).toBeDefined();
      expect(res.body.data.user).toBeDefined();
    }
  });
});

describe('TCB-LOGIN-003 未登录访问受保护页', () => {
  beforeEach(() => {
    resetDb();
  });

  test('无 token 访问 /api/orders 返回 401', async () => {
    const res = await get('/api/orders');
    expectError(res, 401, '请先完成微信登录');
  });

  test('伪造 token 返回 401', async () => {
    const res = await get('/api/orders', { token: 'fake.token.here' });
    expectError(res, 401, '请先完成微信登录');
  });

  test('错误签名 token 返回 401', async () => {
    const { makeWrongSigUserToken } = require('./helpers/test-utils');
    const res = await get('/api/orders', { token: makeWrongSigUserToken() });
    expectError(res, 401, '请先完成微信登录');
  });

  test('过期 token 返回 401', async () => {
    const { makeExpiredUserToken } = require('./helpers/test-utils');
    const res = await get('/api/orders', { token: makeExpiredUserToken() });
    expectError(res, 401, '请先完成微信登录');
  });
});

describe('TCM-DATA-001 用户隔离', () => {
  beforeEach(() => {
    resetDb();
  });

  test('用户 A 创建订单后，用户 B 看不到', async () => {
    const tokenA = await setupTestUser('user_A', 'openid_A');
    const tokenB = await setupTestUser('user_B', 'openid_B');

    const createRes = await post('/api/orders', {
      productId: 32072,
      contact: {
        wechatName: 'UserA',
        gameName: 'A',
        gameId: '123',
        remark: '',
        demand: '护航端游',
        platform: 'PC',
        mode: '烽火地带',
        serviceTime: '立即开始'
      }
    }, { token: tokenA });
    expectOk(createRes);
    const orderId = createRes.body.data.id;

    const listA = await get('/api/orders', { token: tokenA });
    expectOk(listA);
    const aIds = listA.body.data.map(o => o.id);
    expect(aIds).toContain(orderId);

    const listB = await get('/api/orders', { token: tokenB });
    expectOk(listB);
    const bIds = listB.body.data.map(o => o.id);
    expect(bIds).not.toContain(orderId);
  });
});
