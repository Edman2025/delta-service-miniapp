import { defineConfig, devices } from '@playwright/test';

const e2ePort = Number(process.env.E2E_PORT || 18787);
const e2eBaseURL = process.env.E2E_BASE_URL || `http://127.0.0.1:${e2ePort}`;

export default defineConfig({
  testDir: './e2e',
  fullyParallel: false,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  workers: 1,
  reporter: [
    ['list'],
    ['html', { open: 'never', outputFolder: 'playwright-report' }]
  ],
  use: {
    baseURL: e2eBaseURL,
    trace: 'on-first-retry',
    screenshot: 'only-on-failure',
    video: 'retain-on-failure',
    actionTimeout: 10_000,
    navigationTimeout: 30_000
  },
  projects: [
    {
      name: 'chromium',
      use: {
        ...devices['Desktop Chrome'],
        channel: 'chrome'
      }
    }
  ],
  webServer: process.env.E2E_NO_SERVER ? undefined : {
    command: 'node scripts/start-e2e-server.js',
    url: `${e2eBaseURL}/api/health`,
    reuseExistingServer: false,
    timeout: 30_000,
    env: {
      NODE_ENV: 'test',
      PORT: String(e2ePort),
      USER_TOKEN_SECRET: 'e2e-user-token-secret-32-chars-min',
      ADMIN_TOKEN_SECRET: 'e2e-admin-token-secret-32-chars-min',
      WECHAT_APP_SECRET: 'e2e-app-secret-1234567890',
      WECHAT_MCH_ID: '1234567890',
      WECHAT_PAY_SERIAL_NO: 'TEST_SERIAL_0001',
      WECHAT_PAY_NOTIFY_URL: 'https://test.example.com/api/pay/wechat/notify',
      WECHAT_PAY_PRIVATE_KEY: '-----BEGIN PRIVATE KEY-----\nMIIEvAIBADANBgkqhkiG9w0BAQEFAASCBKYwggSiAgEAAoIBAQDFQzd0o1Bk\n-----END PRIVATE KEY-----',
      WECHAT_PAY_API_V3_KEY: '0123456789abcdef0123456789abcdef',
      WECHAT_REFUND_NOTIFY_URL: 'https://test.example.com/api/pay/wechat/refund/notify',
      ADMIN_USERNAME: 'e2e_admin',
      ADMIN_PASSWORD: 'e2e_admin_password_long'
    }
  }
});
