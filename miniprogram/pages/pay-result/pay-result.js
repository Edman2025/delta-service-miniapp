const { fetchProductById, fetchWorkerById } = require('../../utils/api')
const { applySafeArea } = require('../../utils/safe')
const { enableShareMenu, buildShare, buildTimelineShare } = require('../../utils/share')

Page({
  data: {
    safeStyle: '',
    product: null,
    selectedWorker: null,
    orderId: 'DF202605110001',
    status: 'success',
    resultMap: {
      success: {
        icon: '✓',
        title: '咨询已提交',
        desc: '客服会根据服务规则与您确认安排',
        primary: '查看记录',
        secondary: '返回首页'
      },
      fail: {
        icon: '!',
        title: '咨询未完成',
        desc: '请联系客服继续处理',
        primary: '联系客服',
        secondary: '联系客服'
      },
      cancel: {
        icon: '…',
        title: '咨询已取消',
        desc: '可返回首页重新查看服务内容',
        primary: '查看记录',
        secondary: '返回首页'
      }
    },
    result: null
  },
  onLoad(options) {
    applySafeArea(this)
    enableShareMenu()
    const status = options.status || 'success'
    this.setData({
      status,
      result: this.data.resultMap[status] || this.data.resultMap.success,
      orderId: options.orderId || this.data.orderId
    })
    this.productId = options.id
    this.workerId = options.workerId || ''
    this.loadRemoteData()
  },
  loadRemoteData() {
    const tasks = []
    if (this.productId) tasks.push(fetchProductById(this.productId))
    if (this.workerId) tasks.push(fetchWorkerById(this.workerId))
    Promise.all(tasks)
      .then(values => {
        const [product, selectedWorker] = values
        this.setData({
          product: product || null,
          selectedWorker: selectedWorker || null
        })
      })
      .catch(() => {
        wx.showToast({ title: '结果页数据加载失败', icon: 'none' })
      })
  },
  primaryAction() {
    if (this.data.status === 'fail') {
      wx.navigateBack()
      return
    }
    this.goOrders()
  },
  secondaryAction() {
    if (this.data.status === 'fail') {
      wx.showToast({ title: '客服已接入', icon: 'none' })
      return
    }
    this.goHome()
  },
  goOrders() {
    wx.switchTab({ url: '/pages/orders/orders' })
  },
  goHome() {
    wx.switchTab({ url: '/pages/home/home' })
  },
  onShareAppMessage() {
    return buildShare({
      title: '战术协作｜三角洲行动交流服务',
      path: '/pages/home/home'
    })
  },
  onShareTimeline() {
    return buildTimelineShare({
      title: '战术协作｜三角洲行动交流服务'
    })
  }
})
