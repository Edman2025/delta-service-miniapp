const { fetchWorkerById } = require('../../utils/api')
const { applySafeArea } = require('../../utils/safe')
const { enableShareMenu, buildShare, buildTimelineShare } = require('../../utils/share')

Page({
  data: {
    safeStyle: '',
    worker: {
      codeName: '',
      avatarText: '护',
      level: '',
      status: '',
      rating: 0,
      hourPrice: 0,
      servedCount: 0,
      role: '',
      bio: '',
      tags: [],
      mapsText: '',
      platformsText: '',
      serviceTypesText: '',
      difficultiesText: '',
      selectionNotice: '',
      canOrder: false,
      canReserve: false,
      actionDisabled: true
    },
    canOrder: false,
    canReserve: false,
    actionClass: 'ghost-btn',
    actionText: '预约咨询'
  },
  onLoad(options) {
    applySafeArea(this)
    enableShareMenu()
    this.workerId = options.id
    if (!this.workerId) {
      wx.showToast({ title: '缺少护航参数', icon: 'none' })
      wx.navigateBack()
      return
    }
    fetchWorkerById(this.workerId)
      .then(remoteWorker => {
        this.applyWorker(remoteWorker)
      })
      .catch(() => {
        wx.showToast({ title: '护航信息加载失败', icon: 'none' })
        wx.navigateBack()
      })
  },
  applyWorker(worker) {
    if (!worker) return
    this.setData({
      worker,
      canOrder: worker.canOrder,
      canReserve: worker.canReserve,
      actionClass: worker.canOrder || worker.canReserve ? 'primary-btn' : 'ghost-btn',
      actionText: worker.canOrder ? '立即指定' : worker.canReserve ? '预约护航' : '预约咨询'
    })
  },
  back() {
    wx.navigateBack()
  },
  service() {
    wx.showToast({ title: '客服已接入', icon: 'none' })
  },
  toggleFavorite() {
    const worker = { ...this.data.worker, favorite: !this.data.worker.favorite }
    this.setData({ worker })
    wx.showToast({ title: worker.favorite ? '已收藏护航' : '已取消收藏', icon: 'none' })
  },
  goCheckout() {
    if (this.data.canReserve) {
      wx.navigateTo({ url: `/pages/checkout/checkout?workerId=${this.data.worker.id}&reserve=1` })
      return
    }
    if (!this.data.canOrder) {
      wx.showToast({ title: this.data.worker.selectionNotice || '当前仅支持预约咨询', icon: 'none' })
      return
    }
    wx.navigateTo({ url: `/pages/checkout/checkout?workerId=${this.data.worker.id}` })
  },
  onShareAppMessage() {
    const worker = this.data.worker || {}
    return buildShare({
      title: worker.codeName ? `${worker.codeName}｜战术护航可指定下单` : '战术护航可指定打手',
      path: `/pages/worker-detail/worker-detail?id=${worker.id || this.workerId || ''}`
    })
  },
  onShareTimeline() {
    const worker = this.data.worker || {}
    return buildTimelineShare({
      title: worker.codeName ? `${worker.codeName}｜战术护航可指定下单` : '战术护航可指定打手',
      query: `id=${worker.id || this.workerId || ''}`
    })
  }
})
