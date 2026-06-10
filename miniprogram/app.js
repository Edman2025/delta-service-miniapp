const { loginWithWechatCode, getCurrentUser, clearAuthSession } = require('./utils/api')

App({
  onLaunch() {
    this.setSafeAreaVars()
    const savedUser = getCurrentUser()
    if (savedUser) {
      this.globalData.user = savedUser
    }
    void this.login()
  },
  login() {
    if (typeof wx.login !== 'function') return Promise.resolve()
    if (this._loginPromise) return this._loginPromise
    this._loginPromise = new Promise((resolve, reject) => {
      const finish = () => { this._loginPromise = null }
      wx.login({
        success: res => {
          if (!res.code) {
            const error = new Error('微信登录 code 获取失败')
            finish()
            reject(error)
            return
          }
          loginWithWechatCode(res.code)
            .then(session => {
              this.globalData.user = session.user
              finish()
              resolve(session)
            })
            .catch(error => {
              clearAuthSession()
              console.warn('wechat login failed', error)
              finish()
              reject(error)
            })
        },
        fail: error => {
          clearAuthSession()
          this._loginPromise = null
          reject(error)
        }
      })
    })
    return this._loginPromise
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
      phone: ''
    }
  }
})
