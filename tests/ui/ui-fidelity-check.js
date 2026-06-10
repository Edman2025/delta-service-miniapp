'use strict';

/*
  UI 设计还原度评分器
  基于 design-tokens.json 定义的规则，对小程序 / 后台 / 设计稿做匹配评分。

  输入：
    - miniprogram/pages/<name>/<name>.wxss
    - server/admin/styles.css
    - server/admin/index.html

  输出：
    - 总分（0-100）
    - 各项得分
    - 不符合项列表

  退出码：
    - 0 还原度 >= 阈值（默认 80）
    - 1 还原度 < 阈值
    - 2 计算失败
*/

const fs = require('fs');
const path = require('path');

const REPO_ROOT = path.resolve(__dirname, '..', '..');
const TOKENS_FILE = path.join(__dirname, 'design-tokens.json');
const THRESHOLD = Number(process.env.UI_FIDELITY_THRESHOLD || 80);

const tokens = JSON.parse(fs.readFileSync(TOKENS_FILE, 'utf8'));

const COLORS = {
  reset: '\x1b[0m', bold: '\x1b[1m',
  red: '\x1b[31m', green: '\x1b[32m', yellow: '\x1b[33m', cyan: '\x1b[36m'
};
const sevColor = (s) => s === 'high' ? COLORS.red + COLORS.bold
  : s === 'medium' ? COLORS.yellow
  : s === 'low' ? COLORS.cyan : '';

function walkDir(dir, extensions) {
  const files = [];
  if (!fs.existsSync(dir)) return files;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.name === 'node_modules' || entry.name.startsWith('.')) continue;
    if (entry.isDirectory()) {
      files.push(...walkDir(full, extensions));
    } else if (entry.isFile()) {
      if (extensions.some(ext => entry.name.endsWith(ext))) files.push(full);
    }
  }
  return files;
}

function readAllFiles() {
  const miniappWxss = walkDir(path.join(REPO_ROOT, 'miniprogram'), ['.wxss']);
  const adminCss = walkDir(path.join(REPO_ROOT, 'server/admin'), ['.css']);
  const adminHtml = walkDir(path.join(REPO_ROOT, 'server/admin'), ['.html']);
  return { miniappWxss, adminCss, adminHtml };
}

const scoreRules = {
  'color.accent.green': (content, ctx) => {
    if (/35D0A5|35d0a5/.test(content)) {
      return { pass: false, lost: 5, message: '发现 v1 旧色 #35D0A5，应使用 v2 #b9f56d' };
    }
    if (/b9f56d/i.test(content) || /caff80/i.test(content)) {
      return { pass: true, gained: 2, message: '使用 v2 主强调色' };
    }
    return { pass: true, gained: 0, message: '未涉及主强调色' };
  },
  'color.price': (content, ctx) => {
    if (/ffd37c/i.test(content) || /f6b442/i.test(content)) {
      return { pass: true, gained: 2, message: '价格色符合规范' };
    }
    if (/D7B56D/i.test(content)) {
      return { pass: false, lost: 3, message: '使用 v1 价格色 #D7B56D' };
    }
    return { pass: true, gained: 0, message: '未涉及价格色' };
  },
  'color.background.primary': (content, ctx) => {
    if (ctx.fileType === 'wxss' || ctx.fileType === 'css') {
      if (/060706|06070[6-7]/.test(content)) {
        return { pass: true, gained: 1, message: '主背景色 #060706' };
      }
    }
    return { pass: true, gained: 0, message: '未涉及' };
  },
  'borderRadius.card': (content, ctx) => {
    const matches = [...content.matchAll(/border-radius:\s*(\d+)rpx/g)].map(m => Number(m[1]));
    if (matches.length === 0) return { pass: true, gained: 0, message: '无圆角' };
    const max = Math.max(...matches);
    if (max <= 16) {
      return { pass: true, gained: 1, message: `最大圆角 ${max}rpx，符合规范` };
    }
    return { pass: false, lost: 2, message: `圆角过大 (${max}rpx > 16rpx)` };
  },
  'typography.navTitle.weight': (content, ctx) => {
    if (/\.nav-title[^}]*font-weight:\s*(\d+)/.test(content)) {
      const m = content.match(/\.nav-title[^}]*font-weight:\s*(\d+)/);
      const w = Number(m[1]);
      if (w >= 900) return { pass: true, gained: 1, message: `nav-title 字重 ${w}` };
      return { pass: false, lost: 1, message: `nav-title 字重 ${w} < 900` };
    }
    return { pass: true, gained: 0, message: '无 nav-title' };
  },
  'typography.price.weight': (content, ctx) => {
    if (/\.price[^}]*font-weight:\s*(\d+)/.test(content)) {
      const m = content.match(/\.price[^}]*font-weight:\s*(\d+)/);
      const w = Number(m[1]);
      if (w >= 900) return { pass: true, gained: 1, message: `price 字重 ${w}` };
      return { pass: false, lost: 1, message: `price 字重 ${w} < 900` };
    }
    return { pass: true, gained: 0, message: '无 price' };
  },
  'component.sectionTitle.leadingBar': (content, ctx) => {
    if (/\.section-title[^}]*\{/.test(content) || /section-title::before/.test(content)) {
      if (/section-title::before\s*\{[^}]*background:\s*#b9f56d/.test(content)) {
        return { pass: true, gained: 2, message: 'section-title 有绿色前置条' };
      }
      return { pass: false, lost: 2, message: 'section-title 缺前置绿条' };
    }
    return { pass: true, gained: 0, message: '无 section-title' };
  },
  'component.tabBar.active': (content, ctx) => {
    if (/tabbar-item\.active::before|tabbar.*active.*before/.test(content)) {
      if (/linear-gradient\(90deg,\s*#f6b442/i.test(content)) {
        return { pass: true, gained: 2, message: 'tabBar active 有顶部橙绿渐变' };
      }
      return { pass: false, lost: 1, message: 'tabBar active 渐变色不规范' };
    }
    return { pass: true, gained: 0, message: '无 tabBar' };
  }
};

function scoreFiles(files, fileType) {
  let totalGained = 0;
  let totalLost = 0;
  const issues = [];
  const rules = tokens.rules || [];

  rules.forEach(rule => {
    const scorer = scoreRules[rule.id];
    if (!scorer) return;
    let appliedAny = false;
    files.forEach(file => {
      if (rule.id === 'color.accent.green' || rule.id === 'color.price' || rule.id === 'color.background.primary') {
        const content = fs.readFileSync(file, 'utf8');
        const r = scorer(content, { file, fileType });
        if (r.message !== '未涉及主强调色' && r.message !== '未涉及价格色' && r.message !== '未涉及') {
          appliedAny = true;
          totalGained += r.gained || 0;
          totalLost += r.lost || 0;
          if (!r.pass) {
            issues.push({
              rule: rule.id,
              severity: rule.severity,
              file: path.relative(REPO_ROOT, file),
              message: r.message
            });
          }
        }
      } else if (rule.id === 'borderRadius.card') {
        const content = fs.readFileSync(file, 'utf8');
        const r = scorer(content, { file, fileType });
        if (r.message !== '无圆角') {
          appliedAny = true;
          totalGained += r.gained || 0;
          totalLost += r.lost || 0;
          if (!r.pass) {
            issues.push({
              rule: rule.id,
              severity: rule.severity,
              file: path.relative(REPO_ROOT, file),
              message: r.message
            });
          }
        }
      } else {
        const content = fs.readFileSync(file, 'utf8');
        const r = scorer(content, { file, fileType });
        if (r.message !== '无 nav-title' && r.message !== '无 price' && r.message !== '无 section-title' && r.message !== '无 tabBar') {
          appliedAny = true;
          totalGained += r.gained || 0;
          totalLost += r.lost || 0;
          if (!r.pass) {
            issues.push({
              rule: rule.id,
              severity: rule.severity,
              file: path.relative(REPO_ROOT, file),
              message: r.message
            });
          }
        }
      }
    });
  });

  return { gained: totalGained, lost: totalLost, issues };
}

function calculateScore(result) {
  const base = 80;
  const gain = result.gained;
  const loss = result.lost;
  let score = base + gain - loss;
  if (score < 0) score = 0;
  if (score > 100) score = 100;
  return Math.round(score * 100) / 100;
}

function main() {
  const startTime = Date.now();
  console.log('==========================================');
  console.log('   UI 设计还原度评分');
  console.log(`   时间: ${new Date().toISOString()}`);
  console.log('==========================================\n');

  const { miniappWxss, adminCss } = readAllFiles();
  console.log(`扫描文件: 小程序 wxss=${miniappWxss.length}, 后台 css=${adminCss.length}\n`);

  const miniResult = scoreFiles(miniappWxss, 'wxss');
  console.log('--- 小程序 wxss ---');
  console.log(`得分: +${miniResult.gained} / -${miniResult.lost}`);
  console.log(`问题数: ${miniResult.issues.length}`);
  if (miniResult.issues.length > 0) {
    miniResult.issues.slice(0, 10).forEach(issue => {
      const color = sevColor(issue.severity);
      console.log(`  ${color}[${issue.severity.toUpperCase()}]${COLORS.reset} ${issue.file}`);
      console.log(`    ${issue.message}`);
    });
    if (miniResult.issues.length > 10) {
      console.log(`  ... 还有 ${miniResult.issues.length - 10} 个问题`);
    }
  }

  const adminResult = scoreFiles(adminCss, 'css');
  console.log('\n--- 后台 css ---');
  console.log(`得分: +${adminResult.gained} / -${adminResult.lost}`);
  console.log(`问题数: ${adminResult.issues.length}`);

  const combinedGain = miniResult.gained + adminResult.gained;
  const combinedLost = miniResult.lost + adminResult.lost;
  const score = calculateScore({ gained: combinedGain, lost: combinedLost });
  const allIssues = [...miniResult.issues, ...adminResult.issues];

  console.log('\n==========================================');
  console.log(`   综合得分: ${score}/100`);
  console.log(`   阈值: ${THRESHOLD}/100`);
  console.log(`   加分: +${combinedGain}`);
  console.log(`   减分: -${combinedLost}`);
  console.log(`   问题总数: ${allIssues.length}`);
  console.log(`   耗时: ${((Date.now() - startTime) / 1000).toFixed(1)}s`);
  console.log('==========================================\n');

  const breakdown = {
    timestamp: new Date().toISOString(),
    score,
    threshold: THRESHOLD,
    gained: combinedGain,
    lost: combinedLost,
    issueCount: allIssues.length,
    issues: allIssues,
    breakdown: {
      miniapp: {
        gained: miniResult.gained,
        lost: miniResult.lost,
        issueCount: miniResult.issues.length
      },
      admin: {
        gained: adminResult.gained,
        lost: adminResult.lost,
        issueCount: adminResult.issues.length
      }
    }
  };

  const reportPath = path.join(REPO_ROOT, 'tests', 'ui-fidelity-report.json');
  fs.writeFileSync(reportPath, JSON.stringify(breakdown, null, 2));
  console.log(`报告写入: ${reportPath}`);

  if (score >= THRESHOLD) {
    console.log(`\n${COLORS.green}✓ UI 还原度达标 (${score} >= ${THRESHOLD})${COLORS.reset}`);
    process.exit(0);
  } else {
    console.log(`\n${COLORS.red}✗ UI 还原度不达标 (${score} < ${THRESHOLD})${COLORS.reset}`);
    process.exit(1);
  }
}

try {
  main();
} catch (err) {
  console.error('评分失败:', err);
  process.exit(2);
}