const DEFAULT_API_BASE_URL = 'https://api-delta.xunlian.co'
const DEV_API_BASE_URL = 'http://127.0.0.1:8787'
const API_BASE_URL_KEY = 'apiBaseUrl'

function getApiBaseUrl() {
  const saved = wx.getStorageSync(API_BASE_URL_KEY)
  if (saved) return saved
  try {
    const info = wx.getAccountInfoSync()
    const envVersion = info?.miniProgram?.envVersion
    if (envVersion === 'develop') return DEV_API_BASE_URL
  } catch (error) {
    // 微信运行时外读取时忽略，返回默认线上地址
  }
  return DEFAULT_API_BASE_URL
}

function setApiBaseUrl(url) {
  wx.setStorageSync(API_BASE_URL_KEY, url)
}

module.exports = {
  DEFAULT_API_BASE_URL,
  getApiBaseUrl,
  setApiBaseUrl
}
