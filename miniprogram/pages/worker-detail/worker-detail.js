const { fetchWorkerById } = require('../../utils/api')
const { applySafeArea } = require('../../utils/safe')
const { enableShareMenu, buildShare, buildTimelineShare } = require('../../utils/share')
const { showConsultToast } = require('../../utils/review')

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
      wx.showToast({ title: '缺少指导员参数', icon: 'none' })
      wx.navigateBack()
      return
    }
    fetchWorkerById(this.workerId)
      .then(remoteWorker => {
        this.applyWorker(remoteWorker)
      })
      .catch(() => {
        wx.showToast({ title: '指导员信息加载失败', icon: 'none' })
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
      actionText: '预约咨询'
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
    wx.showToast({ title: worker.favorite ? '已收藏指导员' : '已取消收藏', icon: 'none' })
  },
  goCheckout() {
    showConsultToast()
  },
  onShareAppMessage() {
    const worker = this.data.worker || {}
    return buildShare({
      title: worker.codeName ? `${worker.codeName}｜战术协作指导员` : '战术协作指导员',
      path: `/pages/worker-detail/worker-detail?id=${worker.id || this.workerId || ''}`
    })
  },
  onShareTimeline() {
    const worker = this.data.worker || {}
    return buildTimelineShare({
      title: worker.codeName ? `${worker.codeName}｜战术协作指导员` : '战术协作指导员',
      query: `id=${worker.id || this.workerId || ''}`
    })
  }
})
