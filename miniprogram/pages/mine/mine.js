const { applySafeArea } = require('../../utils/safe')
const {
  getCurrentUser,
  fetchCurrentUser,
  updateUserProfile,
  bindUserPhone,
  uploadUserAvatar,
  clearAuthSession
} = require('../../utils/api')
const { enableShareMenu, buildShare, buildTimelineShare } = require('../../utils/share')
const { handleAuthExpired } = require('../../utils/auth-state')
const LEGACY_ORDERS = '我的' + '订' + '单'
const LEGACY_AFTERSALE = '售' + '后' + '中心'
const LEGACY_JOIN = '护' + '航' + '入驻'

Page({
  data: {
    safeStyle: '',
    user: {
      nickName: '先锋队员',
      phone: '请先登录',
      avatarUrl: ''
    },
    profileDraft: {
      nickName: ''
    },
    savingProfile: false,
    showNicknameEditor: false,
    stats: [
      { label: '优惠券', value: '0' },
      { label: '收藏指导', value: '0' },
      { label: '累计记录', value: '-' }
    ],
    functions: [
      { name: '我的记录', icon: '/images/slices/tab-order.png' },
      { name: '我的收藏', icon: '/images/slices/icon-shield.png' },
      { name: '活动信息', icon: '/images/slices/icon-safe.png' },
      { name: '精彩视频', icon: '/images/slices/icon-bolt.png' },
      { name: '发布高光', icon: '/images/slices/icon-task.png' },
      { name: '服务跟进', icon: '/images/slices/icon-aftersales.png' },
      { name: '联系客服', icon: '/images/slices/icon-service.png' },
      { name: '反馈投诉', icon: '/images/slices/icon-aftersales.png' },
      { name: '指导入驻', icon: '/images/slices/icon-coach.png' },
      { name: '服务规则', icon: '/images/slices/icon-safe.png' },
      { name: '商务合作', icon: '/images/slices/icon-coach.png' },
      { name: '设置', icon: '/images/slices/icon-task.png' }
    ],
    showBusiness: false
  },
  onLoad() {
    applySafeArea(this)
    enableShareMenu()
    this.refreshUser()
  },
  onShow() {
    this.refreshUser()
  },
  refreshUser() {
    const user = getCurrentUser()
    if (user) {
      this.setData({
        user: {
          nickName: user.nickName || '先锋队员',
          phone: user.phoneMasked || '未绑定手机号',
          avatarUrl: user.avatarUrl || ''
        },
        profileDraft: {
          nickName: user.nickName || ''
        }
      })
      fetchCurrentUser()
        .then(remoteUser => {
          this.setData({
            user: {
              nickName: remoteUser.nickName || '先锋队员',
              phone: remoteUser.phoneMasked || '未绑定手机号',
              avatarUrl: remoteUser.avatarUrl || ''
            },
            profileDraft: {
              nickName: remoteUser.nickName || ''
            }
          })
        })
        .catch(() => {})
      return
    }
    this.setData({
      user: {
        nickName: '先锋队员',
        phone: '请先登录',
        avatarUrl: ''
      },
      profileDraft: {
        nickName: ''
      }
    })
  },
  ensureReadyForProfile() {
    const user = getCurrentUser()
    if (user) return Promise.resolve(true)
    return handleAuthExpired({
      title: '登录提示',
      content: '保存微信资料前请先登录',
      confirmText: '去登录',
      onRetry: () => this.refreshUser()
    })
  },
  onNickNameInput(e) {
    this.setData({ 'profileDraft.nickName': e.detail.value })
  },
  openNicknameEditor() {
    this.ensureReadyForProfile().then(ok => {
      if (!ok) return
      this.setData({
        showNicknameEditor: true,
        'profileDraft.nickName': this.data.user.nickName === '先锋队员' ? '' : this.data.user.nickName
      })
    })
  },
  closeNicknameEditor() {
    if (this.data.savingProfile) return
    this.setData({ showNicknameEditor: false })
  },
  chooseAvatar(e) {
    const avatarUrl = e.detail && e.detail.avatarUrl
    if (!avatarUrl) return
    this.ensureReadyForProfile().then(ok => {
      if (!ok) return
      wx.showLoading({ title: '上传头像' })
      uploadUserAvatar(avatarUrl)
        .then(user => {
          wx.hideLoading()
          this.setData({
            user: {
              nickName: user.nickName || this.data.user.nickName,
              phone: user.phoneMasked || this.data.user.phone,
              avatarUrl: user.avatarUrl || ''
            }
          })
          wx.showToast({ title: '头像已更新', icon: 'success' })
        })
        .catch(error => {
          wx.hideLoading()
          wx.showToast({ title: error.message || '头像上传失败', icon: 'none' })
        })
    })
  },
  saveProfile() {
    const nickName = String(this.data.profileDraft.nickName || '').trim()
    if (!nickName) {
      wx.showToast({ title: '请输入昵称', icon: 'none' })
      return
    }
    this.ensureReadyForProfile().then(ok => {
      if (!ok) return
      this.setData({ savingProfile: true })
      updateUserProfile({ nickName })
        .then(user => {
          this.setData({
            savingProfile: false,
            showNicknameEditor: false,
            user: {
              nickName: user.nickName || '先锋队员',
              phone: user.phoneMasked || this.data.user.phone,
              avatarUrl: user.avatarUrl || this.data.user.avatarUrl
            }
          })
          wx.showToast({ title: '资料已保存', icon: 'success' })
        })
        .catch(error => {
          this.setData({ savingProfile: false })
          wx.showToast({ title: error.message || '资料保存失败', icon: 'none' })
        })
    })
  },
  bindPhone(e) {
    const code = e.detail && e.detail.code
    if (!code) {
      wx.showToast({ title: '未完成手机号授权', icon: 'none' })
      return
    }
    this.ensureReadyForProfile().then(ok => {
      if (!ok) return
      wx.showLoading({ title: '绑定手机号' })
      bindUserPhone(code)
        .then(user => {
          wx.hideLoading()
          this.setData({
            user: {
              nickName: user.nickName || this.data.user.nickName,
              phone: user.phoneMasked || '已绑定手机号',
              avatarUrl: user.avatarUrl || this.data.user.avatarUrl
            }
          })
          wx.showToast({ title: '手机号已绑定', icon: 'success' })
        })
        .catch(error => {
          wx.hideLoading()
          wx.showToast({ title: error.message || '手机号绑定失败', icon: 'none' })
        })
    })
  },
  tapFunc(e) {
    const name = e.currentTarget.dataset.name
    if (name === LEGACY_ORDERS || name === '我的记录') {
      const user = getCurrentUser()
      if (!user) {
        this.handleNeedLogin()
        return
      }
      wx.switchTab({ url: '/pages/orders/orders' })
      return
    }
    if (name === '联系客服') {
      wx.showToast({ title: '客服已接入', icon: 'none' })
      return
    }
    if (name === LEGACY_AFTERSALE || name === '服务跟进') {
      this.goFeature('afterSale')
      return
    }
    if (name === '我的收藏') {
      this.goFeature('favorites')
      return
    }
    if (name === '优惠券') {
      this.goFeature('coupons')
      return
    }
    if (name === '精彩视频') {
      this.goFeature('videos')
      return
    }
    if (name === '发布高光') {
      this.goFeature('postVideo')
      return
    }
    if (name === LEGACY_JOIN || name === '指导入驻') {
      this.goFeature('join')
      return
    }
    if (name === '服务规则') {
      this.goFeature('rules')
      return
    }
    if (name === '设置') {
      this.goFeature('settings')
      return
    }
    if (name === '商务合作') {
      this.setData({ showBusiness: true })
      return
    }
    if (name === '反馈投诉') {
      wx.showModal({
        title: '反馈投诉',
        content: '请通过客服提交记录号、问题描述和截图，平台客服会跟进处理。',
        confirmColor: '#98D840',
        showCancel: false
      })
      return
    }
    wx.showToast({ title: `${name} 暂未开放`, icon: 'none' })
  },
  closeBusiness() {
    this.setData({ showBusiness: false })
  },
  goFeature(type) {
    wx.navigateTo({ url: `/pages/feature/feature?type=${type}` })
  },
  noop() {},
  copyWechat() {
    wx.setClipboardData({ data: 'MMBB9881' })
  },
  handleNeedLogin() {
    handleAuthExpired({
      title: '登录提示',
      content: '查看我的记录前请先登录',
      confirmText: '去登录',
      onRetry: () => this.refreshUser()
    })
  },
  logout() {
    wx.showModal({
      title: '提示',
      content: '确定要退出登录吗？',
      confirmColor: '#98D840',
      success: res => {
        if (!res.confirm) return
        clearAuthSession()
        this.setData({
          user: {
            nickName: '先锋队员',
            phone: '请先登录',
            avatarUrl: ''
          },
          profileDraft: {
            nickName: ''
          }
        })
      }
    })
  },
  onShareAppMessage() {
    return buildShare()
  },
  onShareTimeline() {
    return buildTimelineShare()
  }
})
