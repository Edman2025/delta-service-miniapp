const DEFAULT_SHARE = {
  title: '战术护航｜三角洲行动护航服务',
  path: '/pages/home/home',
  imageUrl: '/images/slices/banner-hero.png'
}

function enableShareMenu() {
  if (typeof wx.showShareMenu !== 'function') return
  wx.showShareMenu({
    withShareTicket: true,
    menus: ['shareAppMessage', 'shareTimeline']
  })
}

function buildShare(options = {}) {
  return {
    ...DEFAULT_SHARE,
    ...options
  }
}

function buildTimelineShare(options = {}) {
  const share = buildShare(options)
  return {
    title: share.title,
    query: share.query || '',
    imageUrl: share.imageUrl
  }
}

module.exports = {
  DEFAULT_SHARE,
  enableShareMenu,
  buildShare,
  buildTimelineShare
}
