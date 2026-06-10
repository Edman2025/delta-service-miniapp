'use strict';

const fs = require('fs');
const path = require('path');
const { Pool } = require('pg');
const { seedData } = require('../server/src/seed');

const databaseUrl = process.env.TEST_DATABASE_URL || process.env.DATABASE_URL || '';
const describePg = databaseUrl ? describe : describe.skip;

function splitSql(sql) {
  return sql
    .split(/;\s*(?:\n|$)/)
    .map(statement => statement.trim())
    .filter(Boolean);
}

async function resetSchema(pool) {
  await pool.query(`
    DROP TABLE IF EXISTS
      delta_rel_payments,
      delta_rel_orders,
      delta_rel_operation_logs,
      delta_rel_admin_users,
      delta_rel_users,
      delta_rel_workers,
      delta_rel_products,
      delta_schema_migrations,
      delta_payments,
      delta_orders,
      delta_operation_logs,
      delta_admin_users,
      delta_users,
      delta_workers,
      delta_products
    CASCADE
  `);
}

async function applyMigrations(pool) {
  const migrationsDir = path.join(__dirname, '..', 'server', 'migrations');
  const files = fs.readdirSync(migrationsDir)
    .filter(file => /^\d+_.+\.sql$/.test(file))
    .sort();
  for (const file of files) {
    const sql = fs.readFileSync(path.join(migrationsDir, file), 'utf8');
    for (const statement of splitSql(sql)) {
      await pool.query(statement);
    }
  }
}

describePg('PG relational store', () => {
  let pool;
  let store;

  beforeAll(async () => {
    process.env.DATABASE_URL = databaseUrl;
    process.env.NODE_ENV = 'test';
    jest.resetModules();
    pool = new Pool({ connectionString: databaseUrl });
    await resetSchema(pool);
    await applyMigrations(pool);
    store = require('../server/src/store');
  });

  afterAll(async () => {
    if (pool) {
      await resetSchema(pool);
      await pool.end();
    }
    delete process.env.DATABASE_URL;
    jest.resetModules();
  });

  test('writeDb/readDb persists seed data through delta_rel tables', async () => {
    const db = JSON.parse(JSON.stringify(seedData));
    db.users.push({
      id: 'pg_user_1',
      openid: 'pg_openid_1',
      nickName: 'PG User',
      avatarUrl: '',
      createdAt: '2026-06-10 12:00:00',
      updatedAt: '2026-06-10 12:00:00'
    });
    db.orders.push({
      id: 'PG_ORDER_1',
      userId: 'pg_user_1',
      productId: 32072,
      productName: '33三阶段任务（不包损）',
      amount: 288,
      status: '待支付',
      paymentStatus: '待支付',
      dispatchType: 'platform',
      selectedWorkerId: '',
      assignedWorkerId: '',
      contact: { wechatName: 'PG' },
      pricing: { payAmount: 288 },
      productSnapshot: {},
      logs: [{ time: '2026-06-10 12:00:00', text: '创建订单' }],
      internalNotes: [],
      createdAt: '2026-06-10 12:00:00',
      paidAt: '',
      updatedAt: ''
    });
    db.payments.push({
      id: 'PG_PAY_1',
      orderId: 'PG_ORDER_1',
      channel: 'wechat_jsapi',
      amount: 288,
      status: '待支付',
      transactionId: '',
      prepayPackage: 'prepay_id=pg',
      refund: {},
      createdAt: '2026-06-10 12:00:00',
      paidAt: ''
    });

    await store.writeDb(db);
    const result = await store.readDb();

    expect(result.products.length).toBe(seedData.products.length);
    expect(result.workers.length).toBe(seedData.workers.length);
    expect(result.users.some(user => user.openid === 'pg_openid_1')).toBe(true);
    expect(result.orders.find(order => order.id === 'PG_ORDER_1').productId).toBe(32072);
    expect(result.payments.find(payment => payment.id === 'PG_PAY_1').prepayPackage).toBe('prepay_id=pg');

    const counts = await pool.query(`
      SELECT
        (SELECT COUNT(*)::int FROM delta_rel_products) AS products,
        (SELECT COUNT(*)::int FROM delta_rel_orders) AS orders,
        (SELECT COUNT(*)::int FROM delta_rel_payments) AS payments
    `);
    expect(counts.rows[0]).toEqual(expect.objectContaining({
      products: seedData.products.length,
      orders: 1,
      payments: 1
    }));
  });

  test('relational constraints reject orphan payments', async () => {
    await expect(pool.query(
      `INSERT INTO delta_rel_payments (id, order_id, channel, amount, status)
       VALUES ($1, $2, $3, $4, $5)`,
      ['PG_BAD_PAY', 'missing_order', 'wechat_jsapi', 1, '待支付']
    )).rejects.toThrow();
  });

  test('checkDb reports postgres healthy', async () => {
    const status = await store.checkDb();
    expect(status).toEqual({ type: 'postgres', ok: true });
  });
});
