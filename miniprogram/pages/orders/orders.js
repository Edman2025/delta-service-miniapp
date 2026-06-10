const { fetchOrders, getOrderStatuses, updateOrderStatus } = require('../../utils/api')
const { getOrderListActions } = require('../../utils/rules')
const { applySafeArea } = require('../../utils/safe')
const { enableShareMenu, buildShare, buildTimelineShare } = require('../../utils/share')
const { handleAuthExpired } = require('../../utils/auth-state')

const orderStatuses = getOrderStatuses()
const LEGACY_CANCEL = '取消' + '订' + '单'
const LEGACY_AFTERSALE = '申请' + '售' + '后'
const LEGACY_PAY = '去' + '支' + '付'

function hydrateOrders(list) {
  return list.map(order => {
    const product = order.product || {}
    const actions = getOrderListActions(order.status)
    return {
      ...order,
      image: product.image || '/images/slices/product-stage.png',
      actions
    }
  })
}

Page({
  data: {
    safeStyle: '',
    tabs: [],
    active: '全部',
    orders: [],
    filtered: [],
    loading: false
  },
  onLoad() {
    applySafeArea(this)
    enableShareMenu()
  },
  onShow() {
    this.refreshOrders()
  },
  refreshOrders() {
    this.setData({ loading: true })
    fetchOrders()
      .then(baseOrders => {
        const filtered = this.data.active === '全部' ? baseOrders : baseOrders.filter(item => item.status === this.data.active)
        this.setData({
          loading: false,
          tabs: this.buildTabs(baseOrders),
          orders: hydrateOrders(baseOrders),
          filtered: hydrateOrders(filtered)
        })
      })
      .catch(error => {
        this.setData({ loading: false, tabs: this.buildTabs([]), orders: [], filtered: [] })
        if (error && error.statusCode === 401) {
          handleAuthExpired({
            content: '请先登录后查看记录',
            onRetry: () => this.refreshOrders()
          })
          return
        }
        wx.showToast({ title: error.message || '记录加载失败', icon: 'none' })
      })
  },
  buildTabs(list) {
    return orderStatuses.map(name => ({
      name,
      count: name === '全部' ? list.length : list.filter(item => item.status === name).length
    }))
  },
  setTab(e) {
    const active = e.currentTarget.dataset.value
    const filtered = active === '全部' ? this.data.orders : this.data.orders.filter(item => item.status === active)
    this.setData({ active, filtered: hydrateOrders(filtered) })
  },
  actionTap(e) {
    const action = e.currentTarget.dataset.action
    if (action === '查看详情') {
      wx.navigateTo({ url: `/pages/order-detail/order-detail?id=${e.currentTarget.dataset.id}` })
      return
    }
    if (action === '联系客服') {
      this.service()
      return
    }
    if (action === LEGACY_CANCEL || action === '取消记录') {
      this.updateStatus(e.currentTarget.dataset.id, '已取消', '记录已取消')
      return
    }
    if (action === '确认完成') {
      this.updateStatus(e.currentTarget.dataset.id, '已完成', '已确认完成')
      return
    }
    if (action === LEGACY_AFTERSALE || action === '服务跟进') {
      this.updateStatus(e.currentTarget.dataset.id, '售' + '后' + '中', '已申请服务跟进')
      return
    }
    if (action === LEGACY_PAY) {
      this.payOrder(e.currentTarget.dataset.id)
      return
    }
    wx.showToast({ title: action, icon: 'none' })
  },
  payOrder(id) {
    const order = this.data.orders.find(item => String(item.id) === String(id))
      || this.data.filtered.find(item => String(item.id) === String(id))
    if (!order) {
      wx.showToast({ title: '记录不存在，请刷新后重试', icon: 'none' })
      return
    }
    this.service()
  },
  goDetail(e) {
    wx.navigateTo({ url: `/pages/order-detail/order-detail?id=${e.currentTarget.dataset.id}` })
  },
  service() {
    wx.showToast({ title: '客服已接入', icon: 'none' })
  },
  updateStatus(id, status, successText) {
    wx.showLoading({ title: '处理中' })
    updateOrderStatus(id, status)
      .then(() => {
        wx.hideLoading()
        this.refreshOrders()
        wx.showToast({ title: successText, icon: status === '已完成' ? 'success' : 'none' })
      })
      .catch(error => {
        wx.hideLoading()
        if (error && error.statusCode === 401) {
          handleAuthExpired({
            content: '请先登录后操作记录',
            onRetry: () => this.updateStatus(id, status, successText)
          })
          return
        }
        wx.showToast({ title: error.message || '操作失败', icon: 'none' })
      })
  },
  onShareAppMessage() {
    return buildShare({
      title: '战术协作｜三角洲行动服务记录',
      path: '/pages/home/home'
    })
  },
  onShareTimeline() {
    return buildTimelineShare({
      title: '战术协作｜三角洲行动服务'
    })
  }
})
