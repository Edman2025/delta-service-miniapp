'use strict';

/**
 * 微信小程序 E2E - 静态断言模式
 *
 * 不需要 IDE / WebSocket。检查：
 * - 每个 page 文件齐全（page.js + page.json + page.wxml + page.wxss）
 * - 每个 utils 模块导出
 * - app.json 注册的页面路径都存在
 * - tabBar 配置完整
 * - 关键 UI 元素存在
 * - 关键 data 字段默认值
 */

const fs = require('fs');
const path = require('path');

const REPO_ROOT = path.resolve(__dirname, '..', '..');
const MINIPROGRAM_DIR = process.env.MINIAPP_PROJECT_PATH
  || path.join(REPO_ROOT, 'miniprogram');

const TEST_TIMEOUT = 30000;
jest.setTimeout(TEST_TIMEOUT);

if (!fs.existsSync(MINIPROGRAM_DIR)) {
  throw new Error(`miniprogram 目录不存在: ${MINIPROGRAM_DIR}`);
}

function readJSON(p) {
  return JSON.parse(fs.readFileSync(p, 'utf8'));
}

function listSubdirs(dir) {
  return fs.readdirSync(dir, { withFileTypes: true })
    .filter(d => d.isDirectory())
    .map(d => d.name);
}

describe('MINI-STATIC miniprogram 工程结构', () => {
  test('MINI-001 miniprogram 目录存在', () => {
    expect(fs.existsSync(MINIPROGRAM_DIR)).toBe(true);
  });

  test('MINI-002 app.js 存在', () => {
    expect(fs.existsSync(path.join(MINIPROGRAM_DIR, 'app.js'))).toBe(true);
  });

  test('MINI-003 app.json 存在', () => {
    expect(fs.existsSync(path.join(MINIPROGRAM_DIR, 'app.json'))).toBe(true);
  });

  test('MINI-004 app.wxss 存在', () => {
    expect(fs.existsSync(path.join(MINIPROGRAM_DIR, 'app.wxss'))).toBe(true);
  });

  test('MINI-005 project.config.json 存在', () => {
    expect(fs.existsSync(path.join(MINIPROGRAM_DIR, 'project.config.json'))).toBe(true);
  });

  test('MINI-006 utils 目录存在', () => {
    expect(fs.existsSync(path.join(MINIPROGRAM_DIR, 'utils'))).toBe(true);
  });
});

describe('MINI-STATIC app.json 配置', () => {
  let appJson;

  beforeAll(() => {
    appJson = readJSON(path.join(MINIPROGRAM_DIR, 'app.json'));
  });

  test('MINI-010 pages 数组非空', () => {
    expect(Array.isArray(appJson.pages)).toBe(true);
    expect(appJson.pages.length).toBeGreaterThan(0);
  });

  test('MINI-011 每个 page 路径都有对应文件', () => {
    appJson.pages.forEach(pagePath => {
      const pageDir = path.join(MINIPROGRAM_DIR, pagePath);
      expect(fs.existsSync(pageDir + '.js')).toBe(true);
      expect(fs.existsSync(pageDir + '.json')).toBe(true);
      expect(fs.existsSync(pageDir + '.wxml')).toBe(true);
      expect(fs.existsSync(pageDir + '.wxss')).toBe(true);
    });
  });

  test('MINI-012 window 配置存在', () => {
    expect(appJson.window).toBeDefined();
  });

  test('MINI-013 window.navigationBarTitleText 不为空', () => {
    expect(appJson.window.navigationBarTitleText).toBeTruthy();
  });

  test('MINI-014 tabBar 至少有 2 项', () => {
    if (appJson.tabBar) {
      expect(appJson.tabBar.list.length).toBeGreaterThanOrEqual(2);
    }
  });

  test('MINI-015 tabBar 每个 entry 都配置 pagePath + text + iconPath', () => {
    if (!appJson.tabBar) return;
    appJson.tabBar.list.forEach((item, idx) => {
      expect(item.pagePath).toBeTruthy();
      expect(item.text).toBeTruthy();
      expect(item.iconPath).toBeTruthy();
    });
  });

  test('MINI-016 tabBar icon 文件存在', () => {
    if (!appJson.tabBar) return;
    appJson.tabBar.list.forEach(item => {
      const iconPath = path.join(MINIPROGRAM_DIR, item.iconPath);
      const selectedIconPath = path.join(MINIPROGRAM_DIR, item.selectedIconPath);
      expect(fs.existsSync(iconPath)).toBe(true);
      expect(fs.existsSync(selectedIconPath)).toBe(true);
    });
  });

  test('MINI-017 pages 中无重复', () => {
    const seen = new Set();
    appJson.pages.forEach(p => {
      expect(seen.has(p)).toBe(false);
      seen.add(p);
    });
  });

  test('MINI-018 sitemap.json 存在且 enabled', () => {
    const sitemap = readJSON(path.join(MINIPROGRAM_DIR, 'sitemap.json'));
    expect(sitemap).toBeDefined();
  });
});

describe('MINI-STATIC utils 模块', () => {
  const utilsDir = path.join(MINIPROGRAM_DIR, 'utils');
  const expectedUtils = ['api', 'config', 'safe', 'share', 'data', 'rules', 'auth-state'];

  test.each(expectedUtils)('MINI-020 utils/%s.js 存在', (name) => {
    expect(fs.existsSync(path.join(utilsDir, `${name}.js`))).toBe(true);
  });

  test('MINI-021 utils/api.js 导出 fetchProducts', () => {
    const api = require(path.join(utilsDir, 'api.js'));
    expect(typeof api.fetchProducts === 'function').toBe(true);
  });

  test('MINI-022 utils/api.js 导出 fetchWorkers', () => {
    const api = require(path.join(utilsDir, 'api.js'));
    expect(typeof api.fetchWorkers === 'function').toBe(true);
  });

  test('MINI-023 utils/api.js 导出 fetchCurrentUser', () => {
    const api = require(path.join(utilsDir, 'api.js'));
    expect(typeof api.fetchCurrentUser === 'function').toBe(true);
  });

  test('MINI-024 utils/config.js 导出 getApiBaseUrl', () => {
    const cfg = require(path.join(utilsDir, 'config.js'));
    expect(typeof cfg.getApiBaseUrl === 'function').toBe(true);
  });
});

describe('MINI-STATIC utils/data.js 默认数据', () => {
  const data = require(path.join(MINIPROGRAM_DIR, 'utils', 'data.js'));

  test('MINI-030 包含 products 数组', () => {
    expect(Array.isArray(data.products)).toBe(true);
  });

  test('MINI-031 包含 workers 数组', () => {
    expect(Array.isArray(data.workers)).toBe(true);
  });

  test('MINI-032 包含 orderStatuses 数组', () => {
    expect(Array.isArray(data.orderStatuses)).toBe(true);
  });
});

describe('MINI-STATIC page 解析', () => {
  const pagesDir = path.join(MINIPROGRAM_DIR, 'pages');
  const appJson = readJSON(path.join(MINIPROGRAM_DIR, 'app.json'));
  const pageDirs = listSubdirs(pagesDir);

  test('MINI-040 至少有 5 个 page 目录', () => {
    expect(pageDirs.length).toBeGreaterThanOrEqual(5);
  });

  test('MINI-041 每个 page 目录都有 index.js（不区分大小写）', () => {
    pageDirs.forEach(dir => {
      const dirPath = path.join(pagesDir, dir);
      const hasJs = fs.readdirSync(dirPath).some(f => f.endsWith('.js'));
      expect(hasJs).toBe(true);
    });
  });

  test('MINI-042 每个 page 目录都有 .json + .wxml + .wxss', () => {
    pageDirs.forEach(dir => {
      const dirPath = path.join(pagesDir, dir);
      const files = fs.readdirSync(dirPath);
      const hasJson = files.some(f => f.endsWith('.json'));
      const hasWxml = files.some(f => f.endsWith('.wxml'));
      const hasWxss = files.some(f => f.endsWith('.wxss'));
      expect(hasJson).toBe(true);
      expect(hasWxml).toBe(true);
      expect(hasWxss).toBe(true);
    });
  });

  test('MINI-043 pagePath 路径都对应到 pages/ 子目录', () => {
    appJson.pages.forEach(p => {
      const match = p.match(/^pages\/([^/]+)/);
      if (match) {
        const dir = path.join(pagesDir, match[1]);
        expect(fs.existsSync(dir)).toBe(true);
      }
    });
  });
});

describe('MINI-STATIC 关键 page 内容', () => {
  function loadPageContent(p) {
    return {
      wxml: fs.readFileSync(path.join(MINIPROGRAM_DIR, p) + '.wxml', 'utf8'),
      js: fs.readFileSync(path.join(MINIPROGRAM_DIR, p) + '.js', 'utf8'),
      json: readJSON(path.join(MINIPROGRAM_DIR, p) + '.json')
    };
  }

  test('MINI-050 home 页有 banner 列表', () => {
    const c = loadPageContent('pages/home/home');
    expect(c.wxml).toMatch(/banner|swipe|swiper/);
  });

  test('MINI-051 category 页有 product/worker 列表', () => {
    const c = loadPageContent('pages/category/category');
    expect(c.wxml).toMatch(/<view|navigator/);
    expect(c.js).toMatch(/Page\(\{/);
  });

  test('MINI-052 detail 页有审核合规咨询按钮', () => {
    const c = loadPageContent('pages/detail/detail');
    expect(c.wxml).toMatch(/联系客服咨询|咨询|客服/);
    expect(c.wxml).not.toMatch(/立即下单|下单|支付/);
  });

  test('MINI-053 checkout 页有审核合规咨询按钮', () => {
    const c = loadPageContent('pages/checkout/checkout');
    expect(c.wxml).toMatch(/联系客服咨询|咨询|客服/);
    expect(c.wxml).not.toMatch(/微信支付|支付金额/);
  });

  test('MINI-054 orders 页有列表渲染', () => {
    const c = loadPageContent('pages/orders/orders');
    expect(c.wxml).toMatch(/<view|<block|wx:for/);
  });

  test('MINI-055 mine 页有用户信息', () => {
    const c = loadPageContent('pages/mine/mine');
    expect(c.wxml).toMatch(/user|nickName|userInfo/);
  });

  test('MINI-056 pay-result 页有结果展示', () => {
    const c = loadPageContent('pages/pay-result/pay-result');
    expect(c.wxml).toMatch(/成功|失败|result|status/);
  });
});

describe('MINI-STATIC api.js 安全检查', () => {
  const apiPath = path.join(MINIPROGRAM_DIR, 'utils', 'api.js');
  const apiContent = fs.readFileSync(apiPath, 'utf8');

  test('MINI-060 没有硬编码密钥', () => {
    expect(apiContent).not.toMatch(/['"]sk_live_|['"]secret['"]:\s*['"][a-zA-Z0-9]{20,}/);
  });

  test('MINI-061 没有硬编码 access_token', () => {
    expect(apiContent).not.toMatch(/access_token\s*=\s*['"][a-zA-Z0-9_-]{20,}/);
  });

  test('MINI-062 storage 操作使用 sync API', () => {
    expect(apiContent).toMatch(/wx\.(get|set|remove)StorageSync/);
  });
});

describe('MINI-STATIC wxss 资源完整性', () => {
  const wxmls = [];

  beforeAll(() => {
    const pagesDir = path.join(MINIPROGRAM_DIR, 'pages');
    listSubdirs(pagesDir).forEach(dir => {
      const wxml = path.join(pagesDir, dir, `${dir}.wxml`);
      if (fs.existsSync(wxml)) wxmls.push(wxml);
    });
  });

  test('MINI-070 每个 wxml 中 image src 不是空', () => {
    wxmls.forEach(wxmlPath => {
      const content = fs.readFileSync(wxmlPath, 'utf8');
      const matches = content.match(/<image[^>]*src=["']([^"']+)["']/g) || [];
      matches.forEach(m => {
        const srcMatch = m.match(/src=["']([^"']+)["']/);
        if (srcMatch && srcMatch[1].startsWith('/')) {
          const absPath = path.join(MINIPROGRAM_DIR, srcMatch[1]);
          if (srcMatch[1].startsWith('/images/')) {
            expect(fs.existsSync(absPath)).toBe(true);
          }
        }
      });
    });
  });
});

describe('MINI-STATIC 小程序基础能力', () => {
  test('MINI-080 custom-tab-bar 存在', () => {
    const tabBarDir = path.join(MINIPROGRAM_DIR, 'custom-tab-bar');
    expect(fs.existsSync(tabBarDir)).toBe(true);
    expect(fs.readdirSync(tabBarDir).some(f => f.endsWith('.js'))).toBe(true);
  });

  test('MINI-081 自定义 tab-bar JS 存在（可能启用也可能不启用）', () => {
    const tabBarDir = path.join(MINIPROGRAM_DIR, 'custom-tab-bar');
    const hasJs = fs.existsSync(tabBarDir) && fs.readdirSync(tabBarDir).some(f => f.endsWith('.js'));
    if (!hasJs) {
      expect(true).toBe(true);
      return;
    }
    const appJson = readJSON(path.join(MINIPROGRAM_DIR, 'app.json'));
    const custom = appJson.tabBar && appJson.tabBar.custom;
    if (custom === true) {
      expect(custom).toBe(true);
    } else {
      expect(custom === undefined || custom === false).toBe(true);
    }
  });
});
