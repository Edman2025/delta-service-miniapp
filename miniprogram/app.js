const { loginWithWechatCode } = require('./utils/api')

App({
  onLaunch() {
    this.setSafeAreaVars()
    this.login()
  },
  login() {
    if (typeof wx.login !== 'function') return
    wx.login({
      success: res => {
        if (!res.code) return
        loginWithWechatCode(res.code)
          .then(session => {
            this.globalData.user = session.user
          })
          .catch(error => {
            console.warn('wechat login failed', error)
          })
      }
    })
  },
  setSafeAreaVars() {
    const fallbackWindow = {
      statusBarHeight: 0,
      windowWidth: 390
    }
    let windowInfo = fallbackWindow
    let menu = {}

    try {
      windowInfo = typeof wx.getWindowInfo === 'function' ? wx.getWindowInfo() : fallbackWindow
      menu = typeof wx.getMenuButtonBoundingClientRect === 'function' ? wx.getMenuButtonBoundingClientRect() : {}
    } catch (error) {
      console.warn('safe area init failed, using fallback values', error)
    }

    const statusBarHeight = windowInfo.statusBarHeight || 0
    const navContentHeight = menu.height || 32
    const navTop = menu.top || statusBarHeight + 6
    const navHeight = navTop + navContentHeight + 8
    const windowWidth = windowInfo.windowWidth || 390
    const menuLeft = typeof menu.left === 'number' && menu.left > 0 ? menu.left : windowWidth - 96
    const menuRight = Math.max(88, windowWidth - menuLeft)
    const navRightInset = menuRight + 8

    wx.setStorageSync('safeArea', {
      statusBarHeight,
      navTop,
      navContentHeight,
      navHeight,
      navRightInset
    })
  },
  globalData: {
    user: {
      nickName: '先锋队员',
      phone: '181****8327'
    }
  }
})
