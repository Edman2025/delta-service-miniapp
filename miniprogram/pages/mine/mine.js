const { applySafeArea } = require('../../utils/safe')
const { enableShareMenu, buildShare, buildTimelineShare } = require('../../utils/share')

Page({
  data: {
    safeStyle: '',
    user: {
      nickName: '先锋队员',
      phone: '181****8327'
    },
    stats: [
      { label: '优惠券', value: '2' },
      { label: '储蓄金', value: '¥0' },
      { label: '累计订单', value: '18' }
    ],
    functions: [
      { name: '我的订单', icon: '/images/slices/tab-order.png' },
      { name: '联系客服', icon: '/images/slices/icon-service.png' },
      { name: '反馈投诉', icon: '/images/slices/icon-aftersales.png' },
      { name: '商务合作', icon: '/images/slices/icon-coach.png' },
      { name: '优惠券', icon: '/images/slices/icon-safe.png' },
      { name: '设置', icon: '/images/slices/icon-task.png' }
    ],
    showBusiness: false
  },
  onLoad() {
    applySafeArea(this)
    enableShareMenu()
  },
  tapFunc(e) {
    const name = e.currentTarget.dataset.name
    if (name === '我的订单') {
      wx.switchTab({ url: '/pages/orders/orders' })
      return
    }
    if (name === '联系客服') {
      wx.showToast({ title: '客服已接入', icon: 'none' })
      return
    }
    if (name === '商务合作') {
      this.setData({ showBusiness: true })
      return
    }
    if (name === '反馈投诉') {
      wx.showModal({
        title: '反馈投诉',
        content: '请通过客服提交订单号、问题描述和截图，平台客服会跟进处理。',
        confirmColor: '#35D0A5',
        showCancel: false
      })
      return
    }
    wx.showToast({ title: `${name} 功能演示`, icon: 'none' })
  },
  closeBusiness() {
    this.setData({ showBusiness: false })
  },
  noop() {},
  copyWechat() {
    wx.setClipboardData({ data: 'MMBB9881' })
  },
  logout() {
    wx.showModal({
      title: '提示',
      content: '确定要退出登录吗？',
      confirmColor: '#35D0A5'
    })
  },
  onShareAppMessage() {
    return buildShare()
  },
  onShareTimeline() {
    return buildTimelineShare()
  }
})
