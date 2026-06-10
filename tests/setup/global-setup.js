'use strict';

const path = require('path');

function setEnv() {
  process.env.NODE_ENV = 'test';
  process.env.SUPPRESS_AUTOLISTEN = '1';
  process.env.WECHAT_APP_SECRET = 'test-app-secret-1234567890';
  process.env.WECHAT_MCH_ID = '1234567890';
  process.env.WECHAT_PAY_SERIAL_NO = 'TEST_SERIAL_0001';
  process.env.WECHAT_PAY_NOTIFY_URL = 'https://test.example.com/api/pay/wechat/notify';
  process.env.WECHAT_PAY_PRIVATE_KEY = '-----BEGIN PRIVATE KEY-----\nMIIEvAIBADANBgkqhkiG9w0BAQEFAASCBKYwggSiAgEAAoIBAQDFQzd0o1Bk\n-----END PRIVATE KEY-----';
  process.env.WECHAT_PAY_API_V3_KEY = '0123456789abcdef0123456789abcdef';
  process.env.WECHAT_REFUND_NOTIFY_URL = 'https://test.example.com/api/pay/wechat/refund/notify';
  process.env.USER_TOKEN_SECRET = 'test-user-token-secret-32-chars-min';
  process.env.ADMIN_TOKEN_SECRET = 'test-admin-token-secret-32-chars-min';
  process.env.ADMIN_USERNAME = 'testadmin';
  process.env.ADMIN_PASSWORD = 'testadminpassword123';
  process.env.PORT = '0';
}

function prepareData() {
  const repoRoot = path.resolve(__dirname, '..', '..');
  const testDataDir = path.join(repoRoot, 'server', 'data');
  const fs = require('fs');
  if (!fs.existsSync(testDataDir)) {
    fs.mkdirSync(testDataDir, { recursive: true });
  }
  const dbFile = path.join(testDataDir, 'db.json');
  const seedData = require(path.join(repoRoot, 'server', 'src', 'seed')).seedData;
  fs.writeFileSync(dbFile, JSON.stringify(seedData, null, 2));
  global.__TEST_PATHS__ = { repoRoot, testDataDir, dbFile };
}

module.exports = async () => {
  setEnv();
  prepareData();
};
