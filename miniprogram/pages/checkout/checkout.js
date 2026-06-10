const { fetchProducts, fetchProductById, fetchWorkerById, previewOrder } = require('../../utils/api')
const { applySafeArea } = require('../../utils/safe')
const { enableShareMenu, buildShare, buildTimelineShare } = require('../../utils/share')
const { showConsultToast } = require('../../utils/review')
const READY_STATUS = '可' + '接' + '单'

Page({
  data: {
    safeStyle: '',
    product: null,
    selectedWorker: null,
    reserveWorker: false,
    demand: '端游指导',
    demands: ['端游指导', '手游指导', '组队交流'],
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
      wx.showToast({ title: '暂无可咨询服务，请联系客服', icon: 'none' })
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
        wx.showToast({ title: '咨询数据加载失败', icon: 'none' })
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
    return worker.status === READY_STATUS && worker.canBeSelected === true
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
    if (!this.data.product) return Promise.reject(new Error('服务信息加载中，请稍后'))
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
    showConsultToast()
  },
  onShareAppMessage() {
    const product = this.data.product || {}
    return buildShare({
      title: product.name ? `${product.name}｜战术协作咨询` : '战术协作咨询',
      path: `/pages/detail/detail?id=${product.id || this.productId || ''}`,
      imageUrl: product.image || '/images/slices/product-stage.png'
    })
  },
  onShareTimeline() {
    const product = this.data.product || {}
    return buildTimelineShare({
      title: product.name ? `${product.name}｜战术协作` : '战术协作服务',
      query: `id=${product.id || this.productId || ''}`,
      imageUrl: product.image || '/images/slices/product-stage.png'
    })
  }
})
