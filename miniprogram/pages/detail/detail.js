const { fetchProductById } = require('../../utils/api')
const { applySafeArea } = require('../../utils/safe')
const { enableShareMenu, buildShare, buildTimelineShare } = require('../../utils/share')

Page({
  data: {
    safeStyle: '',
    product: {
      id: '',
      name: '',
      image: '/images/slices/product-stage.png',
      tags: [],
      price: 0,
      sales: 0,
      guarantee: '不包损',
      duration: '',
      serviceScope: '',
      requirement: '',
      riskRule: '',
      refundRule: '',
      afterSaleRule: '',
      faq: []
    }
  },
  onLoad(options) {
    applySafeArea(this)
    enableShareMenu()
    this.productId = options.id
    if (!this.productId) {
      wx.showToast({ title: '缺少任务参数', icon: 'none' })
      wx.navigateBack()
      return
    }
    fetchProductById(options.id)
      .then(product => {
        this.setData({ product })
      })
      .catch(() => {
        wx.showToast({ title: '任务信息加载失败', icon: 'none' })
      })
  },
  back() {
    wx.navigateBack()
  },
  goCheckout() {
    const productId = this.data.product.id || this.productId
    if (!productId) {
      wx.showToast({ title: '任务信息未就绪，请稍后重试', icon: 'none' })
      return
    }
    wx.navigateTo({ url: `/pages/checkout/checkout?id=${productId}` })
  },
  chooseWorker() {
    wx.switchTab({ url: '/pages/category/category' })
  },
  service() {
    wx.showToast({ title: '客服已接入', icon: 'none' })
  },
  onShareAppMessage() {
    const product = this.data.product || {}
    return buildShare({
      title: product.name ? `${product.name}｜战术护航` : '战术护航服务详情',
      path: `/pages/detail/detail?id=${product.id || this.productId || ''}`,
      imageUrl: product.image || '/images/slices/product-stage.png'
    })
  },
  onShareTimeline() {
    const product = this.data.product || {}
    return buildTimelineShare({
      title: product.name ? `${product.name}｜战术护航` : '战术护航服务详情',
      query: `id=${product.id || this.productId || ''}`,
      imageUrl: product.image || '/images/slices/product-stage.png'
    })
  }
})
