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
        tag: '在线咨询',
        title: '战术协作',
        subTitle: '/ Delta Service',
        action: '咨询服务',
        image: '/images/slices/banner-hero.png'
      },
      {
        type: 'campaign',
        tag: '赛季更新',
        title: '新赛季交流计划',
        subTitle: '在线组队 · 技巧指导 · 客服跟进',
        action: '查看内容',
        image: '/images/slices/banner-season.png'
      }
    ],
    quicks: [
      { name: '端游指导', icon: '/images/slices/icon-pc.png' },
      { name: '移动端', icon: '/images/slices/icon-mobile.png' },
      { name: '路线复盘', icon: '/images/slices/icon-safe.png' },
      { name: '任务技巧', icon: '/images/slices/icon-task.png' },
      { name: '组队交流', icon: '/images/slices/icon-coach.png' }
    ],
    opsMenus: [
      { name: '指导目录', desc: '查看在线队员', icon: '◎', action: 'workers' },
      { name: '精彩视频', desc: '高光与教学', icon: '▶', action: 'videos' },
      { name: '发布高光', desc: '相册上传', icon: '拍', action: 'postVideo' },
      { name: '我的收藏', desc: '常用指导员', icon: '♡', action: 'favorites' },
      { name: '活动信息', desc: '新人说明', icon: '券', action: 'coupons' },
      { name: '指导入驻', desc: '资料考核', icon: '＋', action: 'join' },
      { name: '服务跟进', desc: '客服处理', icon: '盾', action: 'afterSale' },
      { name: '服务规则', desc: '红线说明', icon: '规', action: 'rules' }
    ],
    guarantees: [
      { title: '人工筛选', desc: '资料审核', icon: '/images/slices/icon-shield.png' },
      { title: '在线响应', desc: '客服确认', icon: '/images/slices/icon-bolt.png' },
      { title: '服务跟进', desc: '7×24h', icon: '/images/slices/icon-aftersales.png' }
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
          workers: remoteWorkers.filter(item => item.canOrder || item.canReserve).slice(0, 2)
        })
      })
      .catch(() => {
        this.setData({ products: [], workers: [] })
        wx.showToast({ title: '服务数据加载失败，请稍后再试', icon: 'none' })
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
      this.goCategory({ currentTarget: { dataset: { type: '任务技巧' } } })
      return
    }
    this.goCategory({ currentTarget: { dataset: { type: '端游指导' } } })
  },
  goService() {
    wx.showToast({ title: '客服已接入', icon: 'none' })
  },
  onShareAppMessage() {
    return buildShare({ title: '战术协作｜三角洲行动交流服务' })
  },
  onShareTimeline() {
    return buildTimelineShare({ title: '战术协作｜三角洲行动交流服务' })
  }
})
