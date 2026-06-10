const { fetchProducts, fetchWorkers } = require('../../utils/api')
const { applySafeArea } = require('../../utils/safe')
const { enableShareMenu, buildShare, buildTimelineShare } = require('../../utils/share')

Page({
  data: {
    safeStyle: '',
    products: [],
    workers: [],
    banners: [
      {
        type: 'hero',
        tag: '快速派单中',
        title: '准备接单',
        subTitle: '/ Delta Service',
        action: '快速派单中',
        image: '/images/slices/banner-hero.png'
      },
      {
        type: 'campaign',
        tag: '赛季更新',
        title: '新赛季护航计划',
        subTitle: '纯绿队伍 · 快速响应 · 售后保障',
        action: '查看任务',
        image: '/images/slices/banner-season.png'
      }
    ],
    quicks: [
      { name: '端游护航', icon: '/images/slices/icon-pc.png' },
      { name: '移动端', icon: '/images/slices/icon-mobile.png' },
      { name: '保险箱', icon: '/images/slices/icon-safe.png' },
      { name: '任务代打', icon: '/images/slices/icon-task.png' },
      { name: '陪玩指导', icon: '/images/slices/icon-coach.png' }
    ],
    opsMenus: [
      { name: '护航商城', desc: '挑选在线队员', icon: '◎', action: 'workers' },
      { name: '精彩视频', desc: '高光与教学', icon: '▶', action: 'videos' },
      { name: '发布高光', desc: '相册上传', icon: '拍', action: 'postVideo' },
      { name: '我的收藏', desc: '常用护航', icon: '♡', action: 'favorites' },
      { name: '优惠券', desc: '新人福利', icon: '券', action: 'coupons' },
      { name: '护航入驻', desc: '资料考核', icon: '＋', action: 'join' },
      { name: '售后中心', desc: '补时补单', icon: '盾', action: 'afterSale' },
      { name: '服务规则', desc: '红线说明', icon: '规', action: 'rules' }
    ],
    guarantees: [
      { title: '纯绿队伍', desc: '人工筛选', icon: '/images/slices/icon-shield.png' },
      { title: '快速派单', desc: '10s 响应', icon: '/images/slices/icon-bolt.png' },
      { title: '售后保障', desc: '7×24h', icon: '/images/slices/icon-aftersales.png' }
    ]
  },
  onLoad() {
    applySafeArea(this)
    enableShareMenu()
    this.loadRemoteData()
  },
  loadRemoteData() {
    Promise.all([fetchProducts(), fetchWorkers()])
      .then(([remoteProducts, remoteWorkers]) => {
        this.setData({
          products: remoteProducts.slice(0, 4).map((item, index) => ({
            ...item,
            badge: index === 0 ? '热销' : item.guarantee
          })),
          workers: remoteWorkers.filter(item => item.status === '可接单').slice(0, 2)
        })
      })
      .catch(() => {
        this.setData({ products: [], workers: [] })
        wx.showToast({ title: '护航与任务数据加载失败，请稍后再试', icon: 'none' })
      })
  },
  goCategory(e) {
    const type = e.currentTarget.dataset.type || ''
    wx.setStorageSync('categoryHint', type)
    wx.switchTab({ url: '/pages/category/category' })
  },
  goDetail(e) {
    wx.navigateTo({ url: `/pages/detail/detail?id=${e.currentTarget.dataset.id}` })
  },
  goWorker(e) {
    wx.navigateTo({ url: `/pages/worker-detail/worker-detail?id=${e.currentTarget.dataset.id}` })
  },
  tapOps(e) {
    const action = e.currentTarget.dataset.action
    if (action === 'workers') {
      wx.switchTab({ url: '/pages/category/category' })
      return
    }
    wx.navigateTo({ url: `/pages/feature/feature?type=${action}` })
  },
  tapBanner(e) {
    const type = e.currentTarget.dataset.type || ''
    if (type === 'campaign') {
      this.goCategory({ currentTarget: { dataset: { type: '任务代打' } } })
      return
    }
    this.goCategory({ currentTarget: { dataset: { type: '端游护航' } } })
  },
  goService() {
    wx.showToast({ title: '客服已接入', icon: 'none' })
  },
  onShareAppMessage() {
    return buildShare()
  },
  onShareTimeline() {
    return buildTimelineShare()
  }
})
