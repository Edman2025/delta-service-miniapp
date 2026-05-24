function getSafeStyle() {
  const safe = wx.getStorageSync('safeArea') || {}
  const navHeight = safe.navHeight || 88
  return `padding-top:${navHeight + 8}px`
}

function getNavStyle() {
  const safe = wx.getStorageSync('safeArea') || {}
  const navHeight = safe.navHeight || 88
  const navTop = safe.navTop || 28
  const navRightInset = safe.navRightInset || 112
  return `height:${navHeight}px;padding-top:${navTop}px;padding-right:${navRightInset + 8}px`
}

function applySafeArea(page) {
  page.setData({
    safeStyle: getSafeStyle(),
    navStyle: getNavStyle()
  })
}

module.exports = {
  applySafeArea,
  getSafeStyle,
  getNavStyle
}
