const { fetchOrders, getOrderStatuses, updateOrderStatus } = require('../../utils/api')
const { getOrderListActions } = require('../../utils/rules')
const { applySafeArea } = require('../../utils/safe')
const { enableShareMenu, buildShare, buildTimelineShare } = require('../../utils/share')

const orderStatuses = getOrderStatuses()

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
        wx.showToast({ title: error.message || '订单加载失败', icon: 'none' })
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
    if (action === '取消订单') {
      this.updateStatus(e.currentTarget.dataset.id, '已取消', '订单已取消')
      return
    }
    if (action === '确认完成') {
      this.updateStatus(e.currentTarget.dataset.id, '已完成', '已确认完成')
      return
    }
    if (action === '申请售后') {
      this.updateStatus(e.currentTarget.dataset.id, '售后中', '已申请售后')
      return
    }
    if (action === '去支付') {
      wx.showToast({ title: '请进入详情继续支付', icon: 'none' })
      return
    }
    wx.showToast({ title: action, icon: 'none' })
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
        wx.showToast({ title: error.message || '操作失败', icon: 'none' })
      })
  },
  onShareAppMessage() {
    return buildShare({
      title: '战术护航｜三角洲行动服务订单入口',
      path: '/pages/home/home'
    })
  },
  onShareTimeline() {
    return buildTimelineShare({
      title: '战术护航｜三角洲行动服务'
    })
  }
})
