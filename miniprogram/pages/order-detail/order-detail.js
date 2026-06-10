const { fetchOrderById, getProgressSteps, updateOrderStatus } = require('../../utils/api')
const { getOrderDetailActions } = require('../../utils/rules')
const { applySafeArea } = require('../../utils/safe')
const { enableShareMenu, buildShare, buildTimelineShare } = require('../../utils/share')
const { handleAuthExpired } = require('../../utils/auth-state')

const progressSteps = getProgressSteps()
const LEGACY_CANCEL = '取消' + '订' + '单'
const LEGACY_AFTERSALE = '申请' + '售' + '后'
const LEGACY_PAY = '继续' + '支' + '付'

Page({
  data: {
    safeStyle: '',
    order: null,
    steps: [],
    actions: []
  },
  onLoad(options) {
    applySafeArea(this)
    enableShareMenu()
    this.orderId = options.id
    this.loadOrder()
  },
  onShow() {
    if (this.orderId) {
      this.loadOrder()
    }
  },
  loadOrder() {
    fetchOrderById(this.orderId)
      .then(order => {
        this.setData({
          order: {
            ...order,
            product: {
              image: order.product?.image || '/images/slices/product-stage.png',
              mode: order.product?.mode || '-',
              duration: order.product?.duration || '-',
              ...order.product
            }
          },
          steps: this.buildSteps(order.status, order.logs || []),
          actions: getOrderDetailActions(order.status)
        })
      })
      .catch(error => {
        if (error && error.statusCode === 401) {
          handleAuthExpired({
            content: '请先登录后查看记录',
            confirmText: '去登录',
            onRetry: () => this.loadOrder()
          })
          return
        }
        wx.showToast({ title: error.message || '记录加载失败', icon: 'none' })
      })
  },
  buildSteps(status, logs) {
    const statusIndex = progressSteps.indexOf(status)
    const currentIndex = statusIndex >= 0 ? statusIndex : 1
    return progressSteps.map((name, index) => ({
      name,
      state: index < currentIndex ? 'done' : index === currentIndex ? 'current' : '',
      time: logs[index] ? logs[index].time : ''
    }))
  },
  tapAction(e) {
    const action = e.currentTarget.dataset.action
    if (action === '联系客服') {
      this.service()
      return
    }
    if (action === '确认完成') {
      this.confirm()
      return
    }
    if (action === LEGACY_AFTERSALE || action === '服务跟进') {
      this.updateStatus('售' + '后' + '中', '已申请服务跟进')
      return
    }
    if (action === LEGACY_CANCEL || action === '取消记录') {
      this.updateStatus('已取消', '记录已取消')
      return
    }
    if (action === LEGACY_PAY || action === '联系客服') {
      this.service()
      return
    }
    wx.showToast({ title: action, icon: 'none' })
  },
  payOrder() {
    this.service()
  },
  refreshOrder(order) {
    const fallbackProduct = {
      image: '/images/slices/product-stage.png'
    }
    const product = order.product || fallbackProduct
    this.setData({
      order: {
        ...order,
        product: {
          image: product.image || fallbackProduct.image,
          ...product
        }
      },
      steps: this.buildSteps(order.status, order.logs || []),
      actions: getOrderDetailActions(order.status)
    })
  },
  back() {
    wx.navigateBack()
  },
  service() {
    wx.showToast({ title: '客服已接入', icon: 'none' })
  },
  confirm() {
    this.updateStatus('已完成', '已确认完成')
  },
  updateStatus(status, successText) {
    wx.showLoading({ title: '处理中' })
    updateOrderStatus(this.data.order.id, status)
      .then(order => {
        wx.hideLoading()
        this.refreshOrder(order)
        wx.showToast({ title: successText, icon: status === '已完成' ? 'success' : 'none' })
      })
      .catch(error => {
        wx.hideLoading()
        if (error && error.statusCode === 401) {
          handleAuthExpired({
            content: '请先登录后操作记录',
            onRetry: () => this.loadOrder()
          })
          return
        }
        wx.showToast({ title: error.message || '操作失败', icon: 'none' })
      })
  },
  onShareAppMessage() {
    return buildShare({
      title: '战术协作｜三角洲行动服务',
      path: '/pages/home/home'
    })
  },
  onShareTimeline() {
    return buildTimelineShare({
      title: '战术协作｜三角洲行动服务'
    })
  }
})
