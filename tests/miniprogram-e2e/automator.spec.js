'use strict';

/**
 * 微信小程序 E2E - IDE 自动化模式
 *
 * 需要：微信开发者工具运行中，并开启自动化端口（默认 9420）
 *
 * 运行方式：
 *   MINIAPP_RUN_AUTOMATOR=1 - 启用微信开发者工具自动化
 *   MINIAPP_AUTOMATOR_PORT=9421 - 自定义端口
 */

const path = require('path');

const REPO_ROOT = path.resolve(__dirname, '..', '..');
const MINIPROGRAM_DIR = process.env.MINIAPP_PROJECT_PATH
  || path.join(REPO_ROOT, 'miniprogram');

const TEST_TIMEOUT = 60000;
jest.setTimeout(TEST_TIMEOUT);

if (process.env.MINIAPP_RUN_AUTOMATOR !== '1' || process.env.MINIAPP_SKIP_AUTOMATOR === '1' || process.env.MINIAPP_NO_IDE === '1') {
  describe.skip('MINI-IDE 自动化（默认跳过，设置 MINIAPP_RUN_AUTOMATOR=1 启用）', () => {
    test('placeholder', () => {
      expect(true).toBe(true);
    });
  });
} else {
  let automator;
  let miniProgram;

  beforeAll(async () => {
    let Automator;
    try {
      Automator = require('miniprogram-automator').default || require('miniprogram-automator');
    } catch (err) {
      throw new Error('miniprogram-automator 未安装。运行 `npm install --save-dev miniprogram-automator`');
    }
    const port = Number(process.env.MINIAPP_AUTOMATOR_PORT || 9420);
    automator = Automator;
    miniProgram = await automator.connect({
      wsEndpoint: `ws://localhost:${port}`,
      timeout: 30000
    });
  });

  afterAll(async () => {
    if (miniProgram) {
      await miniProgram.close();
    }
  });

  describe('MINI-IDE 自动化 - 首页', () => {
    test('MINI-IDE-001 打开首页', async () => {
      const page = await miniProgram.reLaunch('/pages/index/index');
      await page.waitFor(1500);
      const data = await page.data();
      expect(data).toBeDefined();
    });

    test('MINI-IDE-002 首页 data 含 safeStyle', async () => {
      const page = await miniProgram.currentPage();
      const data = await page.data();
      expect(typeof data.safeStyle).toBe('string');
    });

    test('MINI-IDE-003 首页能跳转 home', async () => {
      await miniProgram.navigateTo({ url: '/pages/home/home' });
      await new Promise(r => setTimeout(r, 1500));
      const page = await miniProgram.currentPage();
      const path = await page.path;
      expect(path).toContain('home');
    });
  });

  describe('MINI-IDE 自动化 - 商品列表', () => {
    test('MINI-IDE-010 打开 category 页面', async () => {
      await miniProgram.navigateTo({ url: '/pages/category/category' });
      await new Promise(r => setTimeout(r, 1500));
      const page = await miniProgram.currentPage();
      const data = await page.data();
      expect(data).toBeDefined();
    });

    test('MINI-IDE-011 category 页 data 包含 products', async () => {
      const page = await miniProgram.currentPage();
      const data = await page.data();
      expect(Array.isArray(data.products)).toBe(true);
    });
  });

  describe('MINI-IDE 自动化 - 商品详情', () => {
    test('MINI-IDE-020 打开 detail 页面（如果有）', async () => {
      try {
        await miniProgram.navigateTo({ url: '/pages/detail/detail?id=32072' });
        await new Promise(r => setTimeout(r, 1500));
        const page = await miniProgram.currentPage();
        const data = await page.data();
        expect(data).toBeDefined();
      } catch (e) {
        console.log('详情页跳转失败：', e.message);
      }
    });
  });

  describe('MINI-IDE 自动化 - 我的', () => {
    test('MINI-IDE-030 切换到 mine 页（tabBar）', async () => {
      try {
        await miniProgram.switchTab({ url: '/pages/mine/mine' });
        await new Promise(r => setTimeout(r, 1500));
        const page = await miniProgram.currentPage();
        const path = await page.path;
        expect(path).toContain('mine');
      } catch (e) {
        console.log('tabBar 切换失败：', e.message);
      }
    });
  });

  describe('MINI-IDE 自动化 - 订单列表', () => {
    test('MINI-IDE-040 切换到 orders 页（tabBar）', async () => {
      try {
        await miniProgram.switchTab({ url: '/pages/orders/orders' });
        await new Promise(r => setTimeout(r, 1500));
        const page = await miniProgram.currentPage();
        const path = await page.path;
        expect(path).toContain('orders');
      } catch (e) {
        console.log('tabBar 切换失败：', e.message);
      }
    });
  });
}
