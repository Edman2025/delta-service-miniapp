const { enableShareMenu, buildShare, buildTimelineShare } = require('../../utils/share')

Page({
  onLoad() {
    enableShareMenu()
    wx.reLaunch({ url: '/pages/home/home' })
  },
  onShareAppMessage() {
    return buildShare()
  },
  onShareTimeline() {
    return buildTimelineShare()
  }
})
