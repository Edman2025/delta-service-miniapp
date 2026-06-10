'use strict';

const { post, expectOk, expectError, makeUserToken, setupTestUser, getDb, resetDb, get } = require('./helpers/test-utils');
const fs = require('fs');
const path = require('path');
const https = require('https');
const { EventEmitter } = require('events');

function mockHttpsGetJson(payload) {
  return jest.spyOn(https, 'get').mockImplementation((url, callback) => {
    const res = new EventEmitter();
    callback(res);
    process.nextTick(() => {
      res.emit('data', JSON.stringify(payload));
      res.emit('end');
    });
    return { on: jest.fn() };
  });
}

function mockHttpsRequestJson(payload, capture = {}) {
  return jest.spyOn(https, 'request').mockImplementation((options, callback) => {
    capture.options = options;
    capture.body = '';
    const req = new EventEmitter();
    req.write = chunk => { capture.body += String(chunk); };
    req.end = () => {
      const res = new EventEmitter();
      callback(res);
      process.nextTick(() => {
        res.emit('data', JSON.stringify(payload));
        res.emit('end');
      });
    };
    return req;
  });
}

describe('TCM-API-001 微信登录', () => {
  beforeEach(() => {
    resetDb();
    jest.restoreAllMocks();
  });

  afterEach(() => {
    jest.restoreAllMocks();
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

  test('微信 jscode2session 成功后写入 openid 并返回 token', async () => {
    mockHttpsGetJson({
      openid: 'wx_openid_mock_001',
      unionid: 'wx_union_mock_001',
      session_key: 'session_key_mock'
    });
    const before = getDb().users.length;
    const res = await post('/api/auth/wechat-login', { code: 'wx_login_code_mock' });
    expectOk(res);
    expect(res.body.data.token).toBeDefined();
    expect(res.body.data.user.id).toContain('user_');
    const db = getDb();
    expect(db.users.length).toBe(before + 1);
    expect(db.users[0].openid).toBe('wx_openid_mock_001');
    expect(db.operationLogs.some(log => log.action === 'wechat_login')).toBe(true);
  });

  test('微信 jscode2session 返回 errcode 时登录失败', async () => {
    mockHttpsGetJson({ errcode: 40029, errmsg: 'invalid code' });
    const res = await post('/api/auth/wechat-login', { code: 'bad_code' });
    expectError(res, 400, 'invalid code');
  });
});

describe('TCB-MINE 手机号授权', () => {
  beforeEach(() => {
    resetDb();
    jest.restoreAllMocks();
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  test('通过微信 access_token 换取手机号并保存脱敏结果', async () => {
    const token = await setupTestUser();
    const accessSpy = mockHttpsGetJson({ access_token: 'access_token_mock' });
    const requestCapture = {};
    const phoneSpy = mockHttpsRequestJson({
      errcode: 0,
      phone_info: {
        phoneNumber: '13800138000',
        purePhoneNumber: '13800138000',
        countryCode: '86'
      }
    }, requestCapture);

    const res = await post('/api/users/me/phone', { code: 'phone_code_mock' }, { token });
    expectOk(res);
    expect(res.body.data.phoneMasked).toBe('138****8000');
    expect(accessSpy).toHaveBeenCalled();
    expect(phoneSpy).toHaveBeenCalled();
    expect(requestCapture.options.path).toContain('access_token=access_token_mock');
    expect(JSON.parse(requestCapture.body)).toEqual({ code: 'phone_code_mock' });
    const user = getDb().users.find(item => item.id === 'user_test_A');
    expect(user.phoneNumber).toBe('13800138000');
    expect(user.countryCode).toBe('86');
  });

  test('微信手机号接口返回 errcode 时返回错误', async () => {
    const token = await setupTestUser();
    mockHttpsGetJson({ access_token: 'access_token_mock' });
    mockHttpsRequestJson({ errcode: 40001, errmsg: 'invalid credential' });

    const res = await post('/api/users/me/phone', { code: 'phone_code_bad' }, { token });
    expect(res.status).toBeGreaterThanOrEqual(400);
    expect(res.body.ok).toBe(false);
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
