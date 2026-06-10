'use strict';

/**
 * 安全扫描主入口
 *
 * 检查：
 * 1. npm audit 已知漏洞
 * 2. 硬编码密钥（policy.json 中定义的正则）
 * 3. 危险函数（eval / new Function / child_process 拼接 / SQL 字符串拼接）
 * 4. 非 HTTPS URL
 * 5. 依赖包 license
 *
 * 退出码：
 *   0 - 全部通过
 *   1 - 至少 1 个高危/严重
 *   2 - 仅中低风险
 */

const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');

const REPO_ROOT = path.resolve(__dirname, '..', '..');
const POLICY_FILE = path.join(__dirname, 'policy.json');

const args = process.argv.slice(2);
const JSON_OUTPUT = args.includes('--json');
const SKIP_AUDIT = args.includes('--skip-audit');
const SKIP_SOURCE = args.includes('--skip-source');

const policy = JSON.parse(fs.readFileSync(POLICY_FILE, 'utf8'));

const COLORS = {
  reset: '\x1b[0m',
  red: '\x1b[31m',
  green: '\x1b[32m',
  yellow: '\x1b[33m',
  cyan: '\x1b[36m',
  bold: '\x1b[1m'
};

const severityColor = (s) => {
  if (s === 'critical') return COLORS.red + COLORS.bold;
  if (s === 'high') return COLORS.red;
  if (s === 'moderate' || s === 'warn') return COLORS.yellow;
  if (s === 'low') return COLORS.cyan;
  return '';
};

const total = { critical: 0, high: 0, moderate: 0, low: 0, warn: 0, info: 0 };
const findings = [];

function log(symbol, msg) {
  const s = symbol === '✓' ? COLORS.green + symbol + COLORS.reset
    : symbol === '✗' ? COLORS.red + symbol + COLORS.reset
    : symbol === '!' ? COLORS.yellow + symbol + COLORS.reset
    : COLORS.cyan + symbol + COLORS.reset;
  console.log(`${s} ${msg}`);
}

function record(category, severity, title, location, snippet) {
  total[severity] = (total[severity] || 0) + 1;
  findings.push({ category, severity, title, location, snippet });
  const color = severityColor(severity);
  log(severity === 'critical' || severity === 'high' ? '✗' : '!',
    `${color}[${severity.toUpperCase()}]${COLORS.reset} ${category}: ${title}\n    → ${location}${snippet ? '\n    | ' + snippet : ''}`);
}

async function runNpmAudit() {
  if (SKIP_AUDIT) {
    log('→', '跳过 npm audit (--skip-audit)');
    return;
  }

  log('→', '=== 1. npm audit 依赖漏洞扫描 ===');

  let stdout;
  try {
    stdout = execSync('cd ' + JSON.stringify(REPO_ROOT) + ' && npm audit --json --audit-level=low', {
      stdio: ['ignore', 'pipe', 'pipe'],
      encoding: 'utf8',
      maxBuffer: 50 * 1024 * 1024
    });
  } catch (err) {
    if (err.stdout) stdout = err.stdout.toString();
    else {
      log('!', `npm audit 执行异常: ${err.message}`);
      return;
    }
  }

  let audit;
  try {
    audit = JSON.parse(stdout);
  } catch (err) {
    log('!', `npm audit 输出无法解析: ${err.message}`);
    return;
  }

  const vulns = audit.vulnerabilities || {};
  const vulnNames = Object.keys(vulns);

  if (vulnNames.length === 0) {
    log('✓', '未发现依赖漏洞');
    return;
  }

  vulnNames.forEach(name => {
    const v = vulns[name];
    const severity = v.severity;
    const viaList = v.via || [];
    const direct = v.isDirect ? 'direct' : 'transitive';
    const fixAvailable = v.fixAvailable;

    viaList.forEach(via => {
      if (typeof via === 'object' && via.title) {
        record(
          'npm-vulnerability',
          severity,
          `${name}: ${via.title || via.name} (${direct})`,
          via.url || 'n/a',
          fixAvailable ? `fix: ${typeof fixAvailable === 'object' ? fixAvailable.name : fixAvailable}` : ''
        );
      }
    });
  });
}

function shouldScan(filePath) {
  const rel = path.relative(REPO_ROOT, filePath);
  return !policy.ignore_paths.some(p => rel.includes(p));
}

function walkDir(dir) {
  const files = [];
  if (!fs.existsSync(dir)) return files;
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (!shouldScan(full)) continue;
    if (entry.isDirectory()) {
      files.push(...walkDir(full));
    } else if (entry.isFile()) {
      const ext = path.extname(entry.name);
      if (['.js', '.ts', '.mjs', '.cjs', '.json', '.env', '.yml', '.yaml'].includes(ext)) {
        files.push(full);
      }
    }
  }
  return files;
}

function checkLine(content, regex, lineIdx, line) {
  if (policy.ignore_patterns && policy.ignore_patterns.some(p => line.includes(p))) {
    return false;
  }
  return regex.test(line);
}

function scanPatterns(file, patterns, category) {
  scanPatternsWithFilter(file, patterns, category, null);
}

function scanPatternsWithFilter(file, patterns, category, lineFilter) {
  const content = fs.readFileSync(file, 'utf8');
  const lines = content.split('\n');
  for (const p of patterns) {
    let regex;
    try {
      regex = new RegExp(p.regex, 'g');
    } catch (err) {
      continue;
    }
    lines.forEach((line, idx) => {
      if (idx === 0 && line.startsWith('#!')) return;
      if (lineFilter && lineFilter(line)) return;
      if (checkLine(content, regex, idx, line)) {
        const trimmed = line.trim().slice(0, 100);
        record(category, p.severity, p.name, `${path.relative(REPO_ROOT, file)}:${idx + 1}`, trimmed);
      }
    });
  }
}

async function scanSources() {
  if (SKIP_SOURCE) {
    log('→', '跳过源码扫描 (--skip-source)');
    return;
  }

  log('→', '=== 2. 源码硬编码密钥扫描 ===');
  log('→', '=== 3. 危险函数扫描 ===');

  const files = [
    ...walkDir(path.join(REPO_ROOT, 'server')),
    ...walkDir(path.join(REPO_ROOT, 'tests')),
    ...walkDir(path.join(REPO_ROOT, 'miniprogram')),
    ...walkDir(path.join(REPO_ROOT, 'scripts'))
  ];

  const secretPatterns = policy.secret_patterns || [];
  const dangerousPatterns = policy.dangerous_function_patterns || [];
  const urlPatterns = policy.url_patterns || {};

  const excludeUrlPaths = urlPatterns.http_url_in_source?.exclude_paths || [];

  let secretCount = 0;
  let dangerousCount = 0;
  let urlCount = 0;

  files.forEach(file => {
    const rel = path.relative(REPO_ROOT, file);
    if (excludeUrlPaths.some(p => rel.startsWith(p))) return;

    const skipUrlForFile = (policy.url_exclude_files || []).some(p => rel.startsWith(p));
    const skipUrlForKeyword = (line) =>
      (policy.url_exclude_keywords || []).some(kw => line.includes(kw));

    if (secretPatterns.length > 0) scanPatterns(file, secretPatterns, 'secret');
    if (dangerousPatterns.length > 0) scanPatterns(file, dangerousPatterns, 'dangerous-function');
    if (urlPatterns.http_url_in_source && !skipUrlForFile) {
      scanPatternsWithFilter(file, [urlPatterns.http_url_in_source], 'insecure-url', skipUrlForKeyword);
    }
  });

  secretCount = findings.filter(f => f.category === 'secret').length;
  dangerousCount = findings.filter(f => f.category === 'dangerous-function').length;
  urlCount = findings.filter(f => f.category === 'insecure-url').length;

  if (secretCount === 0) log('✓', '未发现硬编码密钥');
  if (dangerousCount === 0) log('✓', '未发现危险函数');
  if (urlCount === 0) log('✓', '未发现非 HTTPS URL');
}

async function scanLicenses() {
  log('→', '=== 4. License 检查 ===');
  let stdout;
  try {
    stdout = execSync(`cd ${JSON.stringify(REPO_ROOT)} && npm ls --all --json`, {
      stdio: ['ignore', 'pipe', 'pipe'],
      encoding: 'utf8',
      maxBuffer: 50 * 1024 * 1024
    });
  } catch (err) {
    if (err.stdout) stdout = err.stdout.toString();
  }

  let tree;
  try {
    tree = JSON.parse(stdout);
  } catch (err) {
    log('!', `npm ls 输出无法解析`);
    return;
  }

  const deniedLicenses = ['AGPL', 'AGPL-3.0', 'AGPL-2.0', 'CC-BY-NC', 'Commons-Clause'];
  const visited = new Set();

  function walk(node) {
    if (!node || visited.has(node.path)) return;
    visited.add(node.path);
    if (node.license) {
      const lic = String(node.license);
      if (deniedLicenses.some(d => lic.includes(d))) {
        record('license', 'high', `${node.name}@${node.version} - ${lic}`, node.path, '');
      }
    }
    if (node.dependencies) {
      Object.values(node.dependencies).forEach(walk);
    }
  }

  walk(tree);
  const licenseIssues = findings.filter(f => f.category === 'license').length;
  if (licenseIssues === 0) log('✓', '未发现禁用 License');
}

async function main() {
  const startTime = Date.now();

  log('→', '========================================');
  log('→', '   安全扫描开始');
  log('→', `   目标: ${REPO_ROOT}`);
  log('→', `   时间: ${new Date().toISOString()}`);
  log('→', '========================================');
  log('→', '');

  await runNpmAudit();
  log('→', '');
  await scanSources();
  log('→', '');
  await scanLicenses();

  log('→', '');
  log('→', '========================================');
  log('→', '   扫描完成');
  log('→', '========================================');
  log('→', `总计问题: ${findings.length}`);
  log('→', `  - critical: ${total.critical || 0}`);
  log('→', `  - high: ${total.high || 0}`);
  log('→', `  - moderate: ${total.moderate || 0}`);
  log('→', `  - low: ${total.low || 0}`);
  log('→', `  - warn: ${total.warn || 0}`);
  log('→', `耗时: ${((Date.now() - startTime) / 1000).toFixed(1)}s`);
  log('→', '');

  if (JSON_OUTPUT) {
    const report = {
      timestamp: new Date().toISOString(),
      totals: total,
      findings,
      passed: total.critical === 0 && total.high === 0
    };
    const reportPath = path.join(REPO_ROOT, 'tests', 'security-report.json');
    fs.writeFileSync(reportPath, JSON.stringify(report, null, 2));
    log('→', `报告写入: ${reportPath}`);
  }

  if (total.critical > 0 || total.high > 0) {
    log('✗', '安全扫描失败：存在 critical / high 风险');
    process.exit(1);
  }
  if (total.moderate > (policy.vulnerability?.moderate_max || 5) ||
      total.low > (policy.vulnerability?.low_max || 20)) {
    log('!', '安全扫描警告：moderate/low 超过阈值');
    process.exit(2);
  }

  log('✓', '安全扫描通过');
  process.exit(0);
}

main().catch(err => {
  console.error('安全扫描异常:', err);
  process.exit(3);
});