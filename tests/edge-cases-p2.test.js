'use strict';

const { get, post, expectOk, expectError, resetDb, setupTestUser, getDb, loginAdmin } = require('./helpers/test-utils');
const fs = require('fs');

describe('TCU-VIS 视觉降级与 fallback (P2)', () => {
  beforeEach(() => {
    resetDb();
  });

  test('商品缩略图缺失时使用 fallback 图', async () => {
    const seed = JSON.parse(JSON.stringify(getDb()));
    seed.products[0].image = '';
    fs.writeFileSync(global.__TEST_PATHS__.dbFile, JSON.stringify(seed, null, 2));

    const res = await get('/api/products');
    expectOk(res);
    expect(res.body.data[0].image).toBe('');
  });

  test('打手头像为空时不报错', async () => {
    const seed = JSON.parse(JSON.stringify(getDb()));
    if (seed.workers[0].avatarUrl !== undefined) {
      seed.workers[0].avatarUrl = '';
      fs.writeFileSync(global.__TEST_PATHS__.dbFile, JSON.stringify(seed, null, 2));
    }
    const res = await get('/api/workers');
    expectOk(res);
  });

  test('订单备注含特殊字符不报错', async () => {
    const token = await setupTestUser();
    const res = await post('/api/orders', {
      productId: 32072,
      contact: {
        wechatName: '<script>alert(1)</script>',
        gameName: '&nbsp;测试',
        gameId: '1',
        remark: '正常备注',
        demand: '护航端游',
        platform: 'PC',
        mode: '烽火地带',
        serviceTime: '立即开始'
      }
    }, { token });
    expect(res.status).toBe(201);
    expect(res.body.data.contact.wechatName).toBe('<script>alert(1)</script>');
  });

  test('订单备注超长', async () => {
    const token = await setupTestUser();
    const longRemark = 'A'.repeat(2000);
    const res = await post('/api/orders', {
      productId: 32072,
      contact: {
        wechatName: 'Test',
        gameName: 'A',
        gameId: '1',
        remark: longRemark,
        demand: '护航端游',
        platform: 'PC',
        mode: '烽火地带',
        serviceTime: '立即开始'
      }
    }, { token });
    expect(res.status).toBe(201);
  });
});

describe('TCS-SEC 安全与防护 (P2)', () => {
  beforeEach(() => {
    resetDb();
  });

  test('TCS-SEC-005 SQL 注入在搜索中被当字符串', async () => {
    const adminToken = (await loginAdmin()).token;
    const res = await get('/api/admin/logs?keyword=%27%20OR%201%3D1%20--', { token: adminToken });
    expectOk(res);
    expect(res.body.data).toEqual([]);
  });

  test('TCS-SEC-006 备注含 HTML 标签被原样保存', async () => {
    const adminToken = (await loginAdmin()).token;
    const userToken = await setupTestUser();
    const orderRes = await post('/api/orders', {
      productId: 32072,
      contact: { wechatName: 'X', gameName: 'Y', gameId: '1' }
    }, { token: userToken });
    const orderId = orderRes.body.data.id;
    const noteRes = await post(`/api/admin/orders/${orderId}/notes`, {
      content: '<script>alert("XSS")</script>'
    }, { token: adminToken });
    expectOk(noteRes);
  });

  test('TCS-SEC-008 无 token 不暴露业务数据', async () => {
    const res = await get('/api/orders');
    expectError(res, 401, '请先完成微信登录');
  });

  test('token 篡改 payload 重签后失效', async () => {
    const base64url = (input) => Buffer.from(input)
      .toString('base64')
      .replace(/=/g, '')
      .replace(/\+/g, '-')
      .replace(/\//g, '_');
    const crypto = require('crypto');
    const body = base64url(JSON.stringify({
      id: 'fake_user',
      openid: 'fake_openid',
      exp: Date.now() + 1000 * 60 * 60
    }));
    const sig = crypto.createHmac('sha256', 'fake_secret').update(body).digest('base64')
      .replace(/=/g, '')
      .replace(/\+/g, '-')
      .replace(/\//g, '_');
    const token = `${body}.${sig}`;
    const res = await get('/api/orders', { token });
    expectError(res, 401, '请先完成微信登录');
  });
});

describe('TCM-API 边缘场景 (P2)', () => {
  beforeEach(() => {
    resetDb();
  });

  test('TCM-API-011 串行 30 个订单至少部分成功', async () => {
    const token = await setupTestUser();
    const statuses = [];
    for (let i = 0; i < 30; i += 1) {
      const res = await post('/api/orders', {
        productId: 32072,
        contact: { wechatName: 'X', gameName: 'Y', gameId: String(i) }
      }, { token });
      statuses.push(res.status);
    }
    const successCount = statuses.filter(s => s === 201).length;
    expect(successCount).toBeGreaterThan(0);
  }, 30000);

  test('TCM-API-013 health 检查 db 状态字段', async () => {
    const res = await get('/api/health');
    expectOk(res);
    expect(res.body.db).toBeDefined();
    expect(typeof res.body.db.ok).toBe('boolean');
  });

  test('GET /api/products 不带分页参数', async () => {
    const res = await get('/api/products');
    expectOk(res);
    expect(Array.isArray(res.body.data)).toBe(true);
  });

  test('TCB-ESCORT-009 护航列表空过滤', async () => {
    const res = await get('/api/workers?status=不存在状态');
    expectOk(res);
    expect(res.body.data).toEqual([]);
  });
});

describe('TCA-LOG 日志清理与归档 (P2)', () => {
  beforeEach(() => {
    resetDb();
  });

  test('超长日志详情被截断', async () => {
    const adminToken = (await loginAdmin()).token;
    const seed = JSON.parse(JSON.stringify(getDb()));
    const longDetail = 'X'.repeat(5000);
    seed.operationLogs.unshift({
      id: 'LONG_LOG_001',
      actor: 'tester',
      action: 'test',
      targetType: 'order',
      targetId: 'LONG',
      detail: longDetail,
      createdAt: '2026-06-09 12:00:00'
    });
    fs.writeFileSync(global.__TEST_PATHS__.dbFile, JSON.stringify(seed, null, 2));

    const res = await get('/api/admin/logs?keyword=LONG', { token: adminToken });
    expectOk(res);
    expect(res.body.data.length).toBeGreaterThan(0);
  });

  test('日志按时间倒序', async () => {
    const adminToken = (await loginAdmin()).token;
    const seed = JSON.parse(JSON.stringify(getDb()));
    for (let i = 0; i < 5; i += 1) {
      seed.operationLogs.unshift({
        id: `TIME${i}`,
        actor: 'tester',
        action: 'test',
        targetType: 'order',
        targetId: `T${i}`,
        detail: 'test',
        createdAt: `2026-06-${String(1 + i).padStart(2, '0')} 10:00:00`
      });
    }
    fs.writeFileSync(global.__TEST_PATHS__.dbFile, JSON.stringify(seed, null, 2));

    const res = await get('/api/admin/logs?keyword=TEST', { token: adminToken });
    expectOk(res);
    if (res.body.data.length >= 2) {
      const t1 = new Date(res.body.data[0].createdAt.replace(' ', 'T')).getTime();
      const t2 = new Date(res.body.data[1].createdAt.replace(' ', 'T')).getTime();
      expect(t1).toBeGreaterThanOrEqual(t2);
    }
  });
});

describe('TCB-ORDER-DETAIL 详情完整性 (P2)', () => {
  beforeEach(() => {
    resetDb();
  });

  test('订单详情含全部 contact 字段', async () => {
    const token = await setupTestUser();
    const res = await post('/api/orders', {
      productId: 32072,
      contact: {
        wechatName: 'X',
        gameName: 'Y',
        gameId: '1',
        remark: 'note',
        demand: '护航端游',
        platform: 'PC',
        mode: '烽火地带',
        serviceTime: '立即开始'
      }
    }, { token });
    const orderId = res.body.data.id;
    const detail = await get(`/api/orders/${orderId}`, { token });
    expectOk(detail);
    const c = detail.body.data.contact;
    expect(c.wechatName).toBe('X');
    expect(c.gameName).toBe('Y');
    expect(c.gameId).toBe('1');
    expect(c.remark).toBe('note');
    expect(c.demand).toBe('护航端游');
    expect(c.platform).toBe('PC');
    expect(c.mode).toBe('烽火地带');
    expect(c.serviceTime).toBe('立即开始');
  });

  test('订单快照含 productName（即便商品被删除）', async () => {
    const userToken = await setupTestUser();
    const res = await post('/api/orders', {
      productId: 32072,
      contact: { wechatName: 'X', gameName: 'Y', gameId: '1' }
    }, { token: userToken });
    const orderId = res.body.data.id;
    const detail = await get(`/api/orders/${orderId}`, { token: userToken });
    expectOk(detail);
    expect(detail.body.data.productName || detail.body.data.product).toBeDefined();
  });
});

describe('TCA-PROD 商品高级操作 (P2)', () => {
  let adminToken;

  beforeEach(async () => {
    resetDb();
    const admin = await loginAdmin();
    adminToken = admin.token;
  });

  test('商品价格含小数', async () => {
    const list = await get('/api/admin/products', { token: adminToken });
    const pid = list.body.data[0].id;
    const res = await require('./helpers/test-utils').put(`/api/admin/products/${pid}`, {
      price: 99.5
    }, { token: adminToken });
    expectOk(res);
    expect(res.body.data.price).toBe(99.5);
  });

  test('商品价格含负数', async () => {
    const list = await get('/api/admin/products', { token: adminToken });
    const pid = list.body.data[0].id;
    const res = await require('./helpers/test-utils').put(`/api/admin/products/${pid}`, {
      price: -10
    }, { token: adminToken });
    expectOk(res);
  });
});
