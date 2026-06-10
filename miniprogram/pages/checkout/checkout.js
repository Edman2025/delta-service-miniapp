const { fetchProducts, fetchProductById, fetchWorkerById, previewOrder, createOrder, preparePayment, syncOrderPayment } = require('../../utils/api')
const { applySafeArea } = require('../../utils/safe')
const { enableShareMenu, buildShare, buildTimelineShare } = require('../../utils/share')
const { handleAuthExpired } = require('../../utils/auth-state')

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
    form: {},
    preview: null,
    previewing: false
  },
  onLoad(options) {
    applySafeArea(this)
    enableShareMenu()
    const productId = options.id
    this.productId = productId || ''
    this.workerId = options.workerId || ''
    this.setData({ reserveWorker: options.reserve === '1' })
    this.loadRemoteData()
  },
  loadRemoteData() {
    const tasks = [this.productId ? fetchProductById(this.productId) : fetchProducts()]
    if (this.workerId) tasks.push(fetchWorkerById(this.workerId))
    Promise.all(tasks)
      .then(([productResult, selectedWorker]) => {
        const product = Array.isArray(productResult)
          ? this.pickProductForWorker(productResult, selectedWorker)
          : productResult
        if (!product) {
          wx.showToast({ title: '暂无可下单商品，请联系后台上架', icon: 'none' })
          return
        }
        this.productId = product.id
        this.setData({
          product,
          selectedWorker: selectedWorker || this.data.selectedWorker
        })
        this.refreshPreview().catch(() => null)
      })
      .catch(() => {
        wx.showToast({ title: '订单数据加载失败', icon: 'none' })
      })
  },
  pickProductForWorker(products, worker) {
    if (!Array.isArray(products) || !products.length) return null
    if (!worker) return products[0]
    const serviceTypes = Array.isArray(worker.serviceTypes) ? worker.serviceTypes : []
    return products.find(item => serviceTypes.includes(item.type)) || products[0]
  },
  back() {
    wx.navigateBack()
  },
  setDemand(e) {
    this.setData({ demand: e.currentTarget.dataset.value, preview: null })
  },
  setPlatform(e) {
    this.setData({ platform: e.currentTarget.dataset.value, preview: null })
  },
  setMode(e) {
    this.setData({ mode: e.currentTarget.dataset.value, preview: null })
  },
  updateField(e) {
    const key = e.currentTarget.dataset.key
    this.setData({ [`form.${key}`]: e.detail.value, preview: null })
  },
  bindServiceTime(e) {
    this.setData({ serviceTime: this.data.serviceTimeOptions[e.detail.value], preview: null })
  },
  canWorkerOrder(worker) {
    if (!worker) return false
    if (worker.canOrder !== undefined) return !!worker.canOrder
    return worker.status === '可接单' && worker.canBeSelected === true
  },
  canWorkerReserve(worker) {
    if (!worker) return false
    if (worker.canReserve !== undefined) return !!worker.canReserve
    return worker.status === '可预约'
  },
  buildOrderPayload() {
    return {
      product: this.data.product,
      form: this.data.form,
      demand: this.data.demand,
      platform: this.data.platform,
      mode: this.data.mode,
      serviceTime: this.data.serviceTime,
      selectedWorker: this.data.selectedWorker,
      reserveWorker: this.data.reserveWorker
    }
  },
  refreshPreview() {
    if (!this.data.product) return Promise.reject(new Error('商品信息加载中，请稍后'))
    this.setData({ previewing: true })
    return previewOrder(this.buildOrderPayload())
      .then(preview => {
        this.setData({
          preview,
          selectedWorker: preview.selectedWorker || this.data.selectedWorker,
          previewing: false
        })
        return preview
      })
      .catch(error => {
        this.setData({ previewing: false })
        throw error
      })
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
    if (selectedWorker && !reserveWorker && !this.canWorkerOrder(selectedWorker)) {
      wx.showToast({ title: '指定护航当前不可接单', icon: 'none' })
      return
    }
    if (selectedWorker && reserveWorker && !this.canWorkerReserve(selectedWorker)) {
      wx.showToast({ title: '当前护航不可预约', icon: 'none' })
      return
    }
    wx.showLoading({ title: '校验订单' })
    this.refreshPreview()
      .then(preview => {
        if (!preview.canPay || !preview.selectionValid) {
          throw new Error(preview.selectionNotice || '当前订单不可支付')
        }
        wx.showLoading({ title: '创建订单' })
        return createOrder(this.buildOrderPayload())
      })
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
            wx.showLoading({ title: '确认支付' })
            syncOrderPayment(order.id)
              .catch(() => null)
              .then(() => {
                wx.hideLoading()
                wx.redirectTo({ url: `/pages/pay-result/pay-result?id=${productId}&orderId=${order.id}&workerId=${selectedWorker ? selectedWorker.id : ''}&status=success` })
              })
          },
          fail: error => {
            const status = error.errMsg && error.errMsg.includes('cancel') ? 'cancel' : 'fail'
            wx.redirectTo({ url: `/pages/pay-result/pay-result?id=${productId}&orderId=${order.id}&workerId=${selectedWorker ? selectedWorker.id : ''}&status=${status}` })
          }
        })
      })
      .catch(error => {
        wx.hideLoading()
        if (error && error.statusCode === 401) {
          handleAuthExpired({
            content: '微信登录已过期，请重新登录后再支付',
            confirmText: '重新登录',
            onRetry: () => this.pay()
          })
          return
        }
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
