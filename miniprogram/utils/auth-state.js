const DEFAULT_TITLE = '登录提示'
const DEFAULT_CONTENT = '请先登录后继续操作'
const DEFAULT_CONFIRM_TEXT = '去登录'
const DEFAULT_LOADING_TEXT = '重新登录'
const DEFAULT_CONFIRM_COLOR = '#98D840'

function ensureLogin({ title, content, confirmText, onRetry } = {}) {
  const modalTitle = title || DEFAULT_TITLE
  const modalContent = content || DEFAULT_CONTENT
  const modalConfirmText = confirmText || DEFAULT_CONFIRM_TEXT
  const app = getApp()

  return new Promise(resolve => {
    wx.showModal({
      title: modalTitle,
      content: modalContent,
      confirmText: modalConfirmText,
      confirmColor: DEFAULT_CONFIRM_COLOR,
      success: result => {
        if (!result.confirm) {
          resolve(false)
          return
        }
        if (!app || typeof app.login !== 'function') {
          const error = new Error('应用登录能力不可用')
          wx.showToast({ title: error.message, icon: 'none' })
          resolve(false)
          return
        }

        wx.showLoading({ title: DEFAULT_LOADING_TEXT })
        Promise.resolve(app.login())
          .then(() => Promise.resolve(onRetry && onRetry()))
          .then(() => {
            wx.hideLoading()
            resolve(true)
          })
          .catch(error => {
            wx.hideLoading()
            wx.showToast({ title: error.message || '登录失败', icon: 'none' })
            resolve(false)
          })
      },
      fail: error => {
        wx.showToast({ title: error.errMsg || '登录弹窗失败', icon: 'none' })
        resolve(false)
      }
    })
  })
}

function handleAuthExpired(options = {}) {
  return ensureLogin({
    title: options.title || '登录失效',
    content: options.content || '微信登录已失效，请重新登录',
    confirmText: options.confirmText || '去登录',
    onRetry: options.onRetry
  })
}

module.exports = {
  ensureLogin,
  handleAuthExpired
}
