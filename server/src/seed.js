const crypto = require('crypto')

function hashPassword(password, salt = crypto.randomBytes(16).toString('hex')) {
  const hash = crypto.pbkdf2Sync(String(password), salt, 210000, 32, 'sha256').toString('hex')
  return `pbkdf2_sha256$210000$${salt}$${hash}`
}

const seedData = {
  products: [
    {
      id: 32072,
      name: '33三阶段任务（不包损）',
      type: '护航',
      platform: '端游',
      mode: '烽火地带',
      price: 288,
      status: '上架',
      sales: '23.4w',
      image: '/images/slices/product-stage.png',
      serviceScope: '三阶段任务推进，包含路线规划、队伍护航、撤离节奏协同。',
      requirement: '建议准备基础装备，具体装备由客服二次确认。',
      riskRule: '不包损服务不承诺装备损耗补偿，异常情况客服介入处理。'
    },
    {
      id: 32074,
      name: '保险箱任务（普通版包损）',
      type: '保险箱',
      platform: '端游',
      mode: '烽火地带',
      price: 888,
      status: '上架',
      sales: '3452',
      image: '/images/slices/product-safe.png',
      serviceScope: '保险箱相关任务护航，覆盖进入、推进、撤离和失败复盘。',
      requirement: '需提前确认任务阶段、地图权限和账号安全状态。',
      riskRule: '普通版包损，符合规则的失败损耗按售后标准补偿。'
    },
    {
      id: 32076,
      name: '新手陪玩指导',
      type: '陪玩',
      platform: '端游',
      mode: '大战场',
      price: 99,
      status: '上架',
      sales: '8540',
      image: '/images/slices/product-stage.png',
      serviceScope: '路线、撤离节奏、装备搭配和对局复盘指导。',
      requirement: '需提前说明当前段位、常用地图和想提升的问题。',
      riskRule: '教学类服务不承诺战绩结果，按服务时长和内容交付。'
    }
  ],
  workers: [
    {
      id: 'worker_1001',
      codeName: '青锋',
      level: 'S级',
      status: '可接单',
      platforms: ['端游'],
      maps: ['航天基地', '巴克什'],
      tags: ['突击', '控点', '撤离护送'],
      hourPrice: 268,
      rating: '4.9',
      servedCount: 1280,
      canBeSelected: true,
      settlementRate: 0.7,
      internalRemark: '高价值订单优先派。'
    },
    {
      id: 'worker_1002',
      codeName: '夜鸦',
      level: 'A级',
      status: '可接单',
      platforms: ['端游', '手游'],
      maps: ['零号大坝', '长弓溪谷'],
      tags: ['路线', '报点', '新人教学'],
      hourPrice: 128,
      rating: '4.9',
      servedCount: 2160,
      canBeSelected: true,
      settlementRate: 0.65,
      internalRemark: '适合新人教学和稳定推进。'
    },
    {
      id: 'worker_1004',
      codeName: '老K',
      level: 'A级',
      status: '可预约',
      platforms: ['端游'],
      maps: ['航天基地', '巴克什'],
      tags: ['保护', '保险箱', '双护'],
      hourPrice: 228,
      rating: '4.8',
      servedCount: 960,
      canBeSelected: false,
      settlementRate: 0.68,
      internalRemark: '保险箱订单可预约。'
    }
  ],
  orders: [],
  payments: [],
  users: [],
  adminUsers: [
    {
      id: 'admin_1',
      username: process.env.ADMIN_USERNAME || 'admin',
      passwordHash: hashPassword(process.env.ADMIN_PASSWORD || cryptoFallbackPassword()),
      role: '超级管理员',
      enabled: true
    }
  ],
  operationLogs: []
}

function cryptoFallbackPassword() {
  return `init-${crypto.randomBytes(12).toString('hex')}`
}

module.exports = { seedData }
