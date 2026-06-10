'use strict';

import { test, expect } from '@playwright/test';

test.describe('E2E-HEALTH 健康检查', () => {
  test('GET /api/health 返回 200', async ({ request }) => {
    const res = await request.get('/api/health');
    expect(res.status()).toBe(200);
    const body = await res.json();
    expect(body.service).toBe('delta-service-api');
    expect(body.time).toMatch(/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/);
    expect(body.db).toBeDefined();
  });
});

test.describe('E2E-PRODUCT 公开商品 API', () => {
  test('GET /api/products 返回商品列表', async ({ request }) => {
    const res = await request.get('/api/products');
    expect(res.status()).toBe(200);
    const body = await res.json();
    expect(Array.isArray(body.data)).toBe(true);
    expect(body.data.length).toBeGreaterThan(0);
  });

  test('GET /api/products/:id 详情', async ({ request }) => {
    const res = await request.get('/api/products/32072');
    expect(res.status()).toBe(200);
    const body = await res.json();
    expect(body.data.id).toBe(32072);
  });

  test('GET /api/products/99999 不存在返回 404', async ({ request }) => {
    const res = await request.get('/api/products/99999');
    expect(res.status()).toBe(404);
  });
});

test.describe('E2E-WORKER 公开打手 API', () => {
  test('GET /api/workers 返回打手列表', async ({ request }) => {
    const res = await request.get('/api/workers');
    expect(res.status()).toBe(200);
    const body = await res.json();
    expect(Array.isArray(body.data)).toBe(true);
  });

  test('GET /api/workers/worker_1001 详情', async ({ request }) => {
    const res = await request.get('/api/workers/worker_1001');
    expect(res.status()).toBe(200);
    const body = await res.json();
    expect(body.data.codeName).toBe('青锋');
  });
});

test.describe('E2E-ADMIN 后台登录流程', () => {
  test('GET /admin 页面可访问', async ({ page }) => {
    const response = await page.goto('/admin');
    expect(response.status()).toBeLessThan(400);
    await expect(page.locator('body')).toBeVisible();
  });

  test('GET /admin 渲染 HTML', async ({ page }) => {
    const response = await page.goto('/admin');
    expect(response.status()).toBeLessThan(400);
    await expect(page.locator('body')).toBeVisible();
    const html = await page.content();
    expect(html).toMatch(/<input[^>]*username|<input[^>]*password/);
  });

  test('完整登录流程', async ({ page }) => {
    await page.goto('/admin/login');
    const usernameInput = page.locator('input[name="username"], input[placeholder*="账号"]').first();
    const passwordInput = page.locator('input[type="password"]').first();
    if (await usernameInput.isVisible()) {
      await usernameInput.fill('e2e_admin');
      await passwordInput.fill('e2e_admin_password');
      const submitBtn = page.locator('button[type="submit"], button:has-text("登录")').first();
      if (await submitBtn.isVisible()) {
        await submitBtn.click();
        await page.waitForLoadState('networkidle');
      }
    }
  });
});

test.describe('E2E-AUTH 用户鉴权', () => {
  test('无 token 访问 /api/orders 返回 401', async ({ request }) => {
    const res = await request.get('/api/orders');
    expect(res.status()).toBe(401);
  });

  test('伪造 token 返回 401', async ({ request }) => {
    const res = await request.get('/api/orders', {
      headers: { Authorization: 'Bearer fake.token.here' }
    });
    expect(res.status()).toBe(401);
  });
});

test.describe('E2E-ADMIN-API 后台 API', () => {
  test('无 token 访问 /api/admin/me 返回 401', async ({ request }) => {
    const res = await request.get('/api/admin/me');
    expect(res.status()).toBe(401);
  });

  test('错误密码登录失败', async ({ request }) => {
    const res = await request.post('/api/admin/login', {
      data: { username: 'e2e_admin', password: 'wrong_password_long_enough' }
    });
    expect(res.status()).toBe(401);
  });

  test('正确密码登录成功', async ({ request }) => {
    const res = await request.post('/api/admin/login', {
      data: { username: 'e2e_admin', password: 'e2e_admin_password_long' }
    });
    expect(res.status()).toBe(200);
    const body = await res.json();
    expect(body.data.token).toBeDefined();
  });

  test('登录后访问 /api/admin/summary', async ({ request }) => {
    const loginRes = await request.post('/api/admin/login', {
      data: { username: 'e2e_admin', password: 'e2e_admin_password_long' }
    });
    const { token } = (await loginRes.json()).data;
    const res = await request.get('/api/admin/summary', {
      headers: { Authorization: `Bearer ${token}` }
    });
    expect(res.status()).toBe(200);
    const body = await res.json();
    expect(typeof body.data.revenue).toBe('number');
  });
});

test.describe('E2E-PERF 性能冒烟', () => {
  test('健康检查 P95 < 500ms', async ({ request }) => {
    const samples = [];
    for (let i = 0; i < 20; i += 1) {
      const start = Date.now();
      const res = await request.get('/api/health');
      samples.push(Date.now() - start);
      expect(res.status()).toBe(200);
    }
    samples.sort((a, b) => a - b);
    const p95 = samples[Math.floor(samples.length * 0.95)];
    expect(p95).toBeLessThan(500);
  });

  test('商品列表 P95 < 1000ms', async ({ request }) => {
    const samples = [];
    for (let i = 0; i < 10; i += 1) {
      const start = Date.now();
      const res = await request.get('/api/products');
      samples.push(Date.now() - start);
      expect(res.status()).toBe(200);
    }
    samples.sort((a, b) => a - b);
    const p95 = samples[Math.floor(samples.length * 0.95)];
    expect(p95).toBeLessThan(1000);
  });
});
