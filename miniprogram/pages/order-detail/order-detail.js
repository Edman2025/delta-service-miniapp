const { fetchOrderById, getProgressSteps, updateOrderStatus } = require('../../utils/api')
const { getOrderDetailActions } = require('../../utils/rules')
const { applySafeArea } = require('../../utils/safe')
const { enableShareMenu, buildShare, buildTimelineShare } = require('../../utils/share')

const progressSteps = getProgressSteps()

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
        wx.showToast({ title: error.message || '订单加载失败', icon: 'none' })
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
    if (action === '申请售后') {
      this.updateStatus('售后中', '已申请售后')
      return
    }
    if (action === '取消订单') {
      this.updateStatus('已取消', '订单已取消')
      return
    }
    if (action === '继续支付') {
      wx.navigateTo({ url: `/pages/checkout/checkout?id=${this.data.order.productId}` })
      return
    }
    wx.showToast({ title: action, icon: 'none' })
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
        wx.showToast({ title: error.message || '操作失败', icon: 'none' })
      })
  },
  onShareAppMessage() {
    return buildShare({
      title: '战术护航｜三角洲行动服务',
      path: '/pages/home/home'
    })
  },
  onShareTimeline() {
    return buildTimelineShare({
      title: '战术护航｜三角洲行动服务'
    })
  }
})
