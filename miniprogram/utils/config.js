const DEFAULT_API_BASE_URL = 'https://api-hepai.xunlian.co/delta-api'
const API_BASE_URL_KEY = 'apiBaseUrl'

function getApiBaseUrl() {
  wx.removeStorageSync(API_BASE_URL_KEY)
  return DEFAULT_API_BASE_URL
}

function setApiBaseUrl(url) {
  if (url && url !== DEFAULT_API_BASE_URL) {
    console.warn('apiBaseUrl override ignored in production build', url)
  }
  wx.removeStorageSync(API_BASE_URL_KEY)
}

module.exports = {
  DEFAULT_API_BASE_URL,
  getApiBaseUrl,
  setApiBaseUrl
}
