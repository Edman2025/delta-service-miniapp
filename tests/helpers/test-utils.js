'use strict';

const request = require('supertest');
const crypto = require('crypto');
const path = require('path');
const fs = require('fs');

const serverModule = require(path.join(global.__TEST_PATHS__.repoRoot, 'server', 'src', 'server'));
const { createApp } = serverModule;

const app = createApp();

function hashPassword(password, salt = 'test-admin-salt') {
  const hash = crypto.pbkdf2Sync(String(password), salt, 210000, 32, 'sha256').toString('hex');
  return `pbkdf2_sha256$210000$${salt}$${hash}`;
}

function resetDb(customSeed) {
  const seedModule = require(path.join(global.__TEST_PATHS__.repoRoot, 'server', 'src', 'seed'));
  const seed = customSeed || seedModule.seedData;
  const data = JSON.parse(JSON.stringify(seed));
  if (!customSeed && Array.isArray(data.adminUsers) && data.adminUsers[0]) {
    data.adminUsers[0].username = process.env.ADMIN_USERNAME || 'testadmin';
    data.adminUsers[0].passwordHash = hashPassword(process.env.ADMIN_PASSWORD || 'testadminpassword123');
    data.adminUsers[0].enabled = true;
  }
  fs.writeFileSync(global.__TEST_PATHS__.dbFile, JSON.stringify(data, null, 2));
}

function getDb() {
  return JSON.parse(fs.readFileSync(global.__TEST_PATHS__.dbFile, 'utf8'));
}

function get(path, options = {}) {
  let req = request(app).get(path);
  if (options.token) req = req.set('Authorization', `Bearer ${options.token}`);
  return req;
}

function post(path, body, options = {}) {
  let req = request(app).post(path).send(body || {});
  if (options.token) req = req.set('Authorization', `Bearer ${options.token}`);
  return req;
}

function put(path, body, options = {}) {
  let req = request(app).put(path).send(body || {});
  if (options.token) req = req.set('Authorization', `Bearer ${options.token}`);
  return req;
}

function del(path, options = {}) {
  let req = request(app).delete(path);
  if (options.token) req = req.set('Authorization', `Bearer ${options.token}`);
  return req;
}

function signAdminToken(payload) {
  const base64url = (input) => Buffer.from(input)
    .toString('base64')
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');
  const secret = process.env.ADMIN_TOKEN_SECRET;
  const body = base64url(JSON.stringify(payload));
  const sig = crypto.createHmac('sha256', secret).update(body).digest('base64')
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');
  return `${body}.${sig}`;
}

function signUserToken(payload) {
  const base64url = (input) => Buffer.from(input)
    .toString('base64')
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');
  const secret = process.env.USER_TOKEN_SECRET;
  const body = base64url(JSON.stringify(payload));
  const sig = crypto.createHmac('sha256', secret).update(body).digest('base64')
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');
  return `${body}.${sig}`;
}

function makeAdminToken(overrides = {}) {
  const payload = {
    id: 'admin_test',
    username: 'testadmin',
    role: '超级管理员',
    permissions: ['*'],
    exp: Date.now() + 1000 * 60 * 60 * 12,
    ...overrides
  };
  return signAdminToken(payload);
}

function makeUserToken(overrides = {}) {
  const payload = {
    id: 'user_test_A',
    openid: 'test_openid_A',
    exp: Date.now() + 1000 * 60 * 60 * 24 * 30,
    ...overrides
  };
  return signUserToken(payload);
}

function makeUserBToken() {
  return makeUserToken({
    id: 'user_test_B',
    openid: 'test_openid_B'
  });
}

function makeExpiredUserToken() {
  return makeUserToken({
    exp: Date.now() - 1000
  });
}

function makeWrongSigUserToken() {
  const base64url = (input) => Buffer.from(input)
    .toString('base64')
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');
  const body = base64url(JSON.stringify({
    id: 'user_test_A',
    openid: 'test_openid_A',
    exp: Date.now() + 1000 * 60 * 60
  }));
  return `${body}.invalid-signature`;
}

async function loginAdmin(username = 'testadmin', password = 'testadminpassword123') {
  const res = await post('/api/admin/login', { username, password });
  return res.body.data;
}

async function setupTestUser(userId = 'user_test_A', openid = 'test_openid_A') {
  const db = getDb();
  if (!db.users) db.users = [];
  if (!db.users.find(u => u.id === userId)) {
    db.users.unshift({
      id: userId,
      openid,
      unionid: '',
      nickName: 'Test User',
      avatarUrl: '',
      createdAt: '2026-01-01 00:00:00',
      updatedAt: '2026-01-01 00:00:00'
    });
    fs.writeFileSync(global.__TEST_PATHS__.dbFile, JSON.stringify(db, null, 2));
  }
  return makeUserToken({ id: userId, openid });
}

function expectOk(res) {
  expect(res.status).toBeGreaterThanOrEqual(200);
  expect(res.status).toBeLessThan(300);
  expect(res.body.ok).not.toBe(false);
}

function expectError(res, status, messagePart) {
  expect(res.status).toBe(status);
  expect(res.body.ok).toBe(false);
  if (messagePart) {
    expect(res.body.message).toContain(messagePart);
  }
}

module.exports = {
  app,
  request,
  get,
  post,
  put,
  del,
  resetDb,
  getDb,
  makeAdminToken,
  makeUserToken,
  makeUserBToken,
  makeExpiredUserToken,
  makeWrongSigUserToken,
  loginAdmin,
  setupTestUser,
  expectOk,
  expectError
};
