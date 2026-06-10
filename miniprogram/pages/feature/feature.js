const { applySafeArea } = require('../../utils/safe')
const { enableShareMenu, buildShare, buildTimelineShare } = require('../../utils/share')

const featureMap = {
  videos: {
    type: 'video',
    icon: '▶',
    title: '精彩视频',
    kicker: '/ Video Plaza',
    desc: '展示老板投稿、护航高光、教学复盘和点赞榜。'
  },
  postVideo: {
    type: 'postVideo',
    icon: '拍',
    title: '发布高光',
    kicker: '/ Upload Review',
    desc: '从手机相册上传三角洲精彩操作，后台审核后展示。',
    rules: [
      '视频需绑定发布账号和订单或护航资料。',
      '禁止展示联系方式、二维码、私下交易和违规内容。',
      '护航账号发布的视频可进入推广奖励审核。'
    ]
  },
  favorites: {
    type: 'empty',
    icon: '♡',
    title: '我的收藏',
    kicker: '/ Favorites',
    desc: '收藏常用护航，后续可从这里快速指定下单。',
    emptyTitle: '收藏列表',
    emptyText: '暂无收藏护航',
    emptyDesc: '进入护航详情页后可收藏已上架护航。'
  },
  coupons: {
    type: 'empty',
    icon: '券',
    title: '优惠券',
    kicker: '/ Coupons',
    desc: '新人券、会员日券和高价值订单优惠将在这里展示。',
    emptyTitle: '券包',
    emptyText: '暂无可用优惠券',
    emptyDesc: '优惠券需要接入营销后台后按账号发放。'
  },
  join: {
    type: 'join',
    icon: '＋',
    title: '护航入驻',
    kicker: '/ Escort Apply',
    desc: '提交资料、战绩和实战录像，通过审核后可进入护航端。',
    steps: [
      { title: '提交基础资料', desc: '年龄、设备、在线时间、擅长地图和服务方向。' },
      { title: '提交实战录像', desc: '不收剪辑集锦，重点看保护、沟通和稳定性。' },
      { title: '预约实战考核', desc: '普通、机密、绝密、教学、保底方向按等级审核。' }
    ]
  },
  afterSale: {
    type: 'afterSale',
    icon: '盾',
    title: '售后中心',
    kicker: '/ Support Center',
    desc: '订单问题、补时、补单、退款和客服仲裁统一从订单发起。',
    items: [
      { icon: '时', title: '申请补时', desc: '服务中断、迟到、沟通异常等情况。' },
      { icon: '单', title: '申请补单', desc: '保底规则内的失败补偿，需要订单记录。' },
      { icon: '裁', title: '客服仲裁', desc: '争议订单需保留录像、聊天和履约证据。' }
    ]
  },
  rules: {
    type: 'rules',
    icon: '规',
    title: '服务规则',
    kicker: '/ Service Rules',
    desc: '明确平台边界，保证订单、售后和护航履约可追踪。',
    rules: [
      '只做本人在线组队服务。',
      '不收账号密码，不扫码上号。',
      '禁止外挂、宏、脚本、DMA 和破坏公平竞技的服务。',
      '保底单下单前需确认地图、金额、目标和补偿边界。',
      '关键订单建议录像留存，售后按订单记录、沟通记录和证据处理。',
      '禁止发送手机号、微信、QQ、二维码和私下交易信息。'
    ]
  },
  settings: {
    type: 'empty',
    icon: '设',
    title: '设置',
    kicker: '/ Settings',
    desc: '账号资料、隐私授权、通知和安全配置。',
    emptyTitle: '账号设置',
    emptyText: '设置项待接入',
    emptyDesc: '后续会接入用户资料、通知和授权管理。'
  }
}

Page({
  data: {
    safeStyle: '',
    feature: featureMap.rules
  },
  onLoad(options) {
    applySafeArea(this)
    enableShareMenu()
    const key = options.type || 'rules'
    this.featureKey = key
    this.setData({ feature: featureMap[key] || featureMap.rules })
  },
  back() {
    wx.navigateBack()
  },
  goOrders() {
    wx.switchTab({ url: '/pages/orders/orders' })
  },
  onShareAppMessage() {
    const feature = this.data.feature
    return buildShare({
      title: `战术护航｜${feature.title}`,
      path: `/pages/feature/feature?type=${this.featureKey || 'rules'}`
    })
  },
  onShareTimeline() {
    const feature = this.data.feature
    return buildTimelineShare({
      title: `战术护航｜${feature.title}`,
      query: `type=${this.featureKey || 'rules'}`
    })
  }
})
