const { fetchProductById, fetchWorkerById, createOrder, preparePayment } = require('../../utils/api')
const { applySafeArea } = require('../../utils/safe')
const { enableShareMenu, buildShare, buildTimelineShare } = require('../../utils/share')

Page({
  data: {
    safeStyle: '',
    product: null,
    selectedWorker: null,
    reserveWorker: false,
    demand: '护航端游',
    demands: ['护航端游', '护航手游', '帮玩'],
    platform: 'PC',
    platforms: ['PC', 'iOS', 'Android', '模拟器'],
    mode: '烽火地带',
    modes: ['烽火地带', '大战场', '活动'],
    serviceTime: '立即开始',
    serviceTimeOptions: ['立即开始', '今天晚间', '明天白天', '联系客服预约'],
    form: {}
  },
  onLoad(options) {
    applySafeArea(this)
    enableShareMenu()
    const productId = options.id
    if (!productId) {
      wx.showToast({ title: '缺少商品参数', icon: 'none' })
      wx.navigateBack()
      return
    }
    this.productId = productId
    this.workerId = options.workerId || ''
    this.setData({ reserveWorker: options.reserve === '1' })
    this.loadRemoteData()
  },
  loadRemoteData() {
    const tasks = [fetchProductById(this.productId)]
    if (this.workerId) tasks.push(fetchWorkerById(this.workerId))
    Promise.all(tasks)
      .then(([product, selectedWorker]) => {
        this.setData({
          product,
          selectedWorker: selectedWorker || this.data.selectedWorker
        })
      })
      .catch(() => {
        wx.showToast({ title: '订单数据加载失败', icon: 'none' })
      })
  },
  back() {
    wx.navigateBack()
  },
  setDemand(e) {
    this.setData({ demand: e.currentTarget.dataset.value })
  },
  setPlatform(e) {
    this.setData({ platform: e.currentTarget.dataset.value })
  },
  setMode(e) {
    this.setData({ mode: e.currentTarget.dataset.value })
  },
  updateField(e) {
    const key = e.currentTarget.dataset.key
    this.setData({ [`form.${key}`]: e.detail.value })
  },
  bindServiceTime(e) {
    this.setData({ serviceTime: this.data.serviceTimeOptions[e.detail.value] })
  },
  pay() {
    if (!this.data.product) {
      wx.showToast({ title: '商品信息加载中，请稍后', icon: 'none' })
      return
    }
    const { form, selectedWorker, reserveWorker } = this.data
    const required = [
      { key: 'wechat', label: '微信昵称' },
      { key: 'gameName', label: '游戏中文ID' },
      { key: 'gameId', label: '游戏数字ID' }
    ]
    const missing = required.find(item => !String(form[item.key] || '').trim())
    if (missing) {
      wx.showToast({ title: `请填写${missing.label}`, icon: 'none' })
      return
    }
    if (selectedWorker && !reserveWorker && !selectedWorker.canOrder) {
      wx.showToast({ title: '指定护航当前不可接单', icon: 'none' })
      return
    }
    if (selectedWorker && reserveWorker && !selectedWorker.canReserve) {
      wx.showToast({ title: '当前护航不可预约', icon: 'none' })
      return
    }
    wx.showLoading({ title: '创建订单' })
    const orderPayload = {
        product: this.data.product,
        form,
        demand: this.data.demand,
        platform: this.data.platform,
        mode: this.data.mode,
        serviceTime: this.data.serviceTime,
        selectedWorker,
        reserveWorker
      }
    createOrder(orderPayload)
      .then(order => {
        wx.showLoading({ title: '拉起微信支付' })
        return preparePayment(order.id).then(paymentParams => ({ order, paymentParams }))
      })
      .then(({ order, paymentParams }) => {
        wx.hideLoading()
        const productId = this.data.product.id || this.productId
        wx.requestPayment({
          ...paymentParams,
          success: () => {
            wx.redirectTo({ url: `/pages/pay-result/pay-result?id=${productId}&orderId=${order.id}&workerId=${selectedWorker ? selectedWorker.id : ''}&status=success` })
          },
          fail: error => {
            const status = error.errMsg && error.errMsg.includes('cancel') ? 'cancel' : 'fail'
            wx.redirectTo({ url: `/pages/pay-result/pay-result?id=${productId}&orderId=${order.id}&workerId=${selectedWorker ? selectedWorker.id : ''}&status=${status}` })
          }
        })
      })
      .catch(error => {
        wx.hideLoading()
        wx.showToast({ title: error.message || '支付发起失败', icon: 'none' })
      })
  },
  onShareAppMessage() {
    const product = this.data.product || {}
    return buildShare({
      title: product.name ? `${product.name}｜战术护航下单` : '战术护航下单',
      path: `/pages/detail/detail?id=${product.id || this.productId || ''}`,
      imageUrl: product.image || '/images/slices/product-stage.png'
    })
  },
  onShareTimeline() {
    const product = this.data.product || {}
    return buildTimelineShare({
      title: product.name ? `${product.name}｜战术护航` : '战术护航服务',
      query: `id=${product.id || this.productId || ''}`,
      imageUrl: product.image || '/images/slices/product-stage.png'
    })
  }
})
