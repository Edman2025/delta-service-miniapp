# 安全扫描与依赖审计

基于 `npm audit` + `audit-ci` + 自定义硬编码密钥扫描 + 危险函数扫描 的多层安全检测。

## 工作原理

| 层 | 工具 | 扫描范围 |
|---|---|---|
| **依赖漏洞** | `npm audit` + `audit-ci` | 已知 CVE 漏洞 |
| **依赖高龄** | `npm audit` (>= 6.0.0 / >= 12.0.0) | 已知风险包 |
| **敏感信息** | 自定义正则 | 硬编码密钥、token、密码 |
| **危险函数** | 自定义正则 | `eval`、`child_process`、SQL 字符串拼接 |
| **HTTPS 强制** | 自定义正则 | 非 HTTPS URL、内网 IP |
| **License** | `npm audit` | 不允许的 license |

## 命令

```bash
# 跑全部安全扫描
npm run test:security

# 仅 npm audit（CI 友好）
npm run test:security:audit

# 直接执行
node security/run-security-scan.js

# JSON 输出
node security/run-security-scan.js --json > security-report.json
```

## 阈值

可在 `security/policy.json` 配置：

| 检查项 | 阈值 |
|---|---|
| 严重漏洞数 | 0（必须修复） |
| 高危漏洞数 | 0（必须修复） |
| 中危漏洞数 | ≤ 5 |
| 低危漏洞数 | ≤ 20 |
| 硬编码密钥 | 0（必须修复） |
| `eval()` 使用 | 0（必须修复） |
| 字符串拼接 SQL | 0（必须修复） |
| 非 HTTPS URL | 0（必须修复） |
| 内网 IP | 报告级（warn） |

## 退出码

| 退出码 | 含义 |
|---|---|
| 0 | 全部通过 |
| 1 | 至少 1 个严重/高危问题 |
| 2 | 仅低风险 |

## CI 集成

```yaml
- name: 安全扫描
  run: |
    cd tests
    npm run test:security
  env:
    SECURITY_FAIL_ON_WARN: 'true'
```

## 修复流程

```
1. 跑 npm run test:security
2. 阅读 security-report.json
3. 修复 / 加白名单
4. 重跑确认 0 高危
5. 提交修复 + 文档说明
```