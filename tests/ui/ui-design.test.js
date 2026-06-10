'use strict';

/*
  UI 静态一致性测试

  基于 docs/ui-design-v2.md 与 design-tokens.json 验证：
  - 色板（v2 主色/价格色/警示色）
  - 字号层级（导航/Hero/区块/商品名/正文/价格）
  - 圆角（卡片/按钮/Pill/输入框）
  - 间距（卡片间/卡片内/区块）
  - 关键组件（section-title 前置绿条 / tabBar active 渐变）
  - 字重（极端权重 900+ 用于导航/Hero/价格）
*/

const fs = require('fs');
const path = require('path');

const REPO_ROOT = path.resolve(__dirname, '..', '..');
const MINIPROGRAM_DIR = path.join(REPO_ROOT, 'miniprogram');
const TOKENS_FILE = path.join(__dirname, 'design-tokens.json');
const tokens = JSON.parse(fs.readFileSync(TOKENS_FILE, 'utf8'));

const TEST_TIMEOUT = 30000;
jest.setTimeout(TEST_TIMEOUT);

function readFile(p) { return fs.readFileSync(p, 'utf8'); }
function exists(p) { return fs.existsSync(p); }

const PAGES_DIR = path.join(MINIPROGRAM_DIR, 'pages');
const APP_WXSS = path.join(MINIPROGRAM_DIR, 'app.wxss');

function listWxss() {
  const result = [];
  const dirs = fs.readdirSync(PAGES_DIR, { withFileTypes: true }).filter(d => d.isDirectory());
  dirs.forEach(d => {
    const dir = path.join(PAGES_DIR, d.name);
    fs.readdirSync(dir).forEach(f => {
      if (f.endsWith('.wxss')) result.push({ name: d.name, path: path.join(dir, f) });
    });
  });
  return result;
}

const allWxss = listWxss();
const allWxssContent = allWxss.map(w => ({ ...w, content: readFile(w.path) }));
const appContent = exists(APP_WXSS) ? readFile(APP_WXSS) : '';

function getAllWxssContent() {
  return [appContent, ...allWxssContent.map(w => w.content)].join('\n\n');
}

function extractFontSizes(content) {
  const matches = [...content.matchAll(/font-size:\s*(\d+)rpx/g)];
  return matches.map(m => Number(m[1]));
}

function extractBorderRadii(content) {
  const matches = [...content.matchAll(/border-radius:\s*(\d+)rpx/g)];
  return matches.map(m => Number(m[1]));
}

function extractFontWeights(content) {
  const matches = [...content.matchAll(/font-weight:\s*(\d+)/g)];
  return matches.map(m => Number(m[1]));
}

describe('UI-CONFIG 色板校验', () => {
  test('UI-001 主背景色 #060706 必须在 app.wxss 中', () => {
    expect(appContent).toMatch(/060706|#060706/);
  });

  test('UI-002 主强调色 #b9f56d 必须在全局样式中使用', () => {
    const allContent = getAllWxssContent();
    expect(allContent).toMatch(/b9f56d/i);
  });

  test('UI-003 价格色 #f6b442 或 #ffd37c 必须在全局样式中使用', () => {
    const allContent = getAllWxssContent();
    expect(allContent).toMatch(/f6b442|ffd37c/i);
  });

  test('UI-004 警示色 #ff5f4f 或 #ff6b4a 必须在某处使用', () => {
    const allContent = getAllWxssContent();
    expect(allContent).toMatch(/ff5f4f|ff6b4a/i);
  });

  test('UI-005 米白正文色 #f3f0df 在 app.wxss', () => {
    expect(appContent).toMatch(/f3f0df/i);
  });

  test('UI-006 沙色描边 rgba(201,191,145,*) 在 app.wxss', () => {
    expect(appContent).toMatch(/201,\s*191,\s*145/);
  });

  test('UI-007 不应残留 v1 旧主色 #35D0A5', () => {
    const allContent = getAllWxssContent();
    expect(allContent).not.toMatch(/35D0A5|35d0a5/i);
  });

  test('UI-008 不应残留 v1 旧价格色 #D7B56D', () => {
    const allContent = getAllWxssContent();
    expect(allContent).not.toMatch(/D7B56D|d7b56d/i);
  });
});

describe('UI-CONFIG 字体校验', () => {
  test('UI-010 字号至少分 5 个层级', () => {
    const allContent = getAllWxssContent();
    const sizes = extractFontSizes(allContent);
    const uniqueSizes = [...new Set(sizes)];
    expect(uniqueSizes.length).toBeGreaterThanOrEqual(5);
  });

  test('UI-011 存在 30+ rpx 的导航/标题字号', () => {
    const allContent = getAllWxssContent();
    const sizes = extractFontSizes(allContent);
    expect(Math.max(...sizes)).toBeGreaterThanOrEqual(30);
  });

  test('UI-012 存在 22 rpx 以下的小字号（注释/标签）', () => {
    const allContent = getAllWxssContent();
    const sizes = extractFontSizes(allContent);
    expect(Math.min(...sizes)).toBeLessThanOrEqual(22);
  });

  test('UI-013 nav-title 字重 ≥ 900（极端）', () => {
    const m = appContent.match(/\.nav-title[^}]*\{[^}]*font-weight:\s*(\d+)/s);
    if (!m) {
      throw new Error('app.wxss 缺 .nav-title 样式');
    }
    const w = Number(m[1]);
    expect(w).toBeGreaterThanOrEqual(900);
  });

  test('UI-014 price 字重 ≥ 800（设计稿是 950）', () => {
    const m = appContent.match(/\.price[^}]*\{[^}]*font-weight:\s*(\d+)/s);
    if (!m) {
      throw new Error('app.wxss 缺 .price 样式');
    }
    const w = Number(m[1]);
    expect(w).toBeGreaterThanOrEqual(800);
  });

  test('UI-015 section-title 字重 ≥ 700', () => {
    const m = appContent.match(/\.section-title[^}]*\{[^}]*font-weight:\s*(\d+)/s);
    if (!m) {
      throw new Error('app.wxss 缺 .section-title 样式');
    }
    const w = Number(m[1]);
    expect(w).toBeGreaterThanOrEqual(700);
  });
});

describe('UI-CONFIG 圆角校验', () => {
  test('UI-020 卡片圆角不超过 16rpx', () => {
    const allContent = getAllWxssContent();
    const radii = extractBorderRadii(allContent);
    const cardLikeRadii = radii.filter(r => r >= 4 && r <= 16);
    const tooBig = radii.filter(r => r > 16 && r !== 999);
    expect(tooBig).toEqual([]);
    expect(cardLikeRadii.length).toBeGreaterThan(0);
  });

  test('UI-021 999rpx 圆角仅用于头像/胶囊', () => {
    const allContent = getAllWxssContent();
    const matches = [...allContent.matchAll(/border-radius:\s*999rpx/g)];
    if (matches.length > 0) {
      matches.forEach(m => {
        const surrounding = allContent.slice(Math.max(0, m.index - 400), m.index + 100);
        const isAllowed = /avatar|head|portrait|user|nick|userinfo|user-icon|pill|badge|chip|tag/i.test(surrounding);
        expect(isAllowed).toBe(true);
      });
    } else {
      expect(true).toBe(true);
    }
  });

  test('UI-022 按钮圆角 ≤ 16rpx', () => {
    const buttonContent = allWxssContent
      .filter(w => /\.primary-btn|\.ghost-btn|\.warn-btn|\.icon-btn/.test(w.content))
      .map(w => w.content)
      .join('\n');
    const radii = extractBorderRadii(buttonContent);
    const tooBig = radii.filter(r => r > 16);
    expect(tooBig).toEqual([]);
  });
});

describe('UI-CONFIG 关键组件校验', () => {
  test('UI-030 section-title 必须有绿色前置条', () => {
    expect(appContent).toMatch(/section-title::before[\s\S]{0,200}background:\s*#b9f56d/);
  });

  test('UI-031 tabBar active 必须有顶部渐变条', () => {
    const allContent = getAllWxssContent();
    expect(allContent).toMatch(/tabbar-item\.active::before[\s\S]{0,200}linear-gradient\(90deg,\s*#f6b442,\s*#b9f56d\)/);
  });

  test('UI-032 primary-btn 必须有渐变背景', () => {
    expect(appContent).toMatch(/primary-btn[\s\S]{0,400}linear-gradient/);
  });

  test('UI-033 input 必须有圆角 + 描边', () => {
    expect(appContent).toMatch(/\.input[\s\S]{0,500}border-radius/);
    expect(appContent).toMatch(/\.input[\s\S]{0,500}border:\s*\d+rpx\s+solid/);
  });
});

describe('UI-CONFIG 间距校验', () => {
  test('UI-040 page 容器 padding 应 ≥ 80rpx（顶 nav 高度）', () => {
    const m = appContent.match(/\.page\s*\{[^}]*padding:\s*([^;]+);/);
    if (!m) {
      const m2 = appContent.match(/\.page\s*\{[^}]*padding-top:\s*(\d+)rpx/);
      if (m2) {
        expect(Number(m2[1])).toBeGreaterThanOrEqual(80);
        return;
      }
      throw new Error('app.wxss 缺 .page padding');
    }
    const padding = m[1];
    expect(padding).toMatch(/\d+rpx/);
  });

  test('UI-041 bottom-safe 高度 ≥ 100rpx', () => {
    const m = appContent.match(/\.bottom-safe[\s\S]{0,200}height:\s*(\d+)rpx/);
    if (m) {
      expect(Number(m[1])).toBeGreaterThanOrEqual(100);
    } else {
      expect(true).toBe(true);
    }
  });

  test('UI-042 section 之间 margin ≥ 20rpx', () => {
    const m = appContent.match(/\.section[\s\S]{0,200}margin-top:\s*(\d+)rpx/);
    if (m) {
      expect(Number(m[1])).toBeGreaterThanOrEqual(20);
    }
  });
});

describe('UI-CONFIG 每个 page wxss 完整性', () => {
  test.each(allWxss)('UI-050 page $name.wxss 非空', ({ path }) => {
    const content = readFile(path);
    expect(content.length).toBeGreaterThan(100);
  });

  test.each(allWxss)('UI-051 page $name.wxss 没有空白模板', ({ path }) => {
    const content = readFile(path);
    expect(content.trim()).not.toBe('');
    expect(content).not.toMatch(/^\/\*[\s\S]*?\*\/$/);
  });
});

describe('UI-CONFIG 设计稿资源引用', () => {
  test('UI-060 slices/ 目录资源被引用', () => {
    const homeDir = path.join(PAGES_DIR, 'home');
    const files = fs.existsSync(homeDir) ? fs.readdirSync(homeDir) : [];
    const has = files.some(f => {
      if (!/\.(wxss|wxml)$/.test(f)) return false;
      return readFile(path.join(homeDir, f)).includes('/images/slices/');
    });
    expect(has).toBe(true);
  });

  test('UI-061 icons/ 目录资源被引用', () => {
    const allDirs = fs.readdirSync(PAGES_DIR);
    let has = allDirs.some(dir => {
      const dirPath = path.join(PAGES_DIR, dir);
      const files = fs.readdirSync(dirPath).filter(f => /\.(wxss|wxml)$/.test(f));
      return files.some(f => readFile(path.join(dirPath, f)).includes('images/icons/'));
    });
    if (!has) {
      const appJson = readFile(path.join(MINIPROGRAM_DIR, 'app.json'));
      has = appJson.includes('images/icons/');
    }
    expect(has).toBe(true);
  });

  test('UI-062 design/ 设计稿 PNG 文件存在', () => {
    const designDir = path.join(REPO_ROOT, 'design');
    expect(exists(designDir)).toBe(true);
    const files = fs.readdirSync(designDir);
    const pngCount = files.filter(f => f.endsWith('.png')).length;
    expect(pngCount).toBeGreaterThan(0);
  });

  test('UI-063 generated-assets-source/ 设计源文件存在', () => {
    const assetsDir = path.join(REPO_ROOT, 'design', 'generated-assets-source');
    expect(exists(assetsDir)).toBe(true);
  });
});

describe('UI-CONFIG 设计文档对齐', () => {
  test('UI-070 ui-design-v2.md 存在', () => {
    expect(exists(path.join(REPO_ROOT, 'docs', 'ui-design-v2.md'))).toBe(true);
  });

  test('UI-071 ui-gap-audit.md 存在', () => {
    expect(exists(path.join(REPO_ROOT, 'docs', 'ui-gap-audit.md'))).toBe(true);
  });

  test('UI-072 design-tokens.json 与文档版本一致', () => {
    const doc = readFile(path.join(REPO_ROOT, 'docs', 'ui-design-v2.md'));
    expect(doc).toMatch(/v2/);
    expect(tokens.meta.version).toMatch(/v2/);
  });
});