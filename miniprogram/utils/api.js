const {
  products,
  workers,
  categories,
  platforms,
  modes,
  priceRanges,
  sortOptions,
  workerStatuses,
  workerMaps,
  workerDifficulties,
  workerSortOptions,
  orderStatuses,
  progressSteps
} = require('./data')
const { getApiBaseUrl } = require('./config')

const AUTH_TOKEN_KEY = 'authToken'
const CURRENT_USER_KEY = 'currentUser'

function getAuthToken() {
  return wx.getStorageSync(AUTH_TOKEN_KEY) || ''
}

function setAuthSession(session) {
  wx.setStorageSync(AUTH_TOKEN_KEY, session.token)
  wx.setStorageSync(CURRENT_USER_KEY, session.user)
}

function request(path, options = {}) {
  const baseUrl = getApiBaseUrl()
  return new Promise((resolve, reject) => {
    wx.request({
      url: `${baseUrl}${path}`,
      method: options.method || 'GET',
      data: options.data || {},
      header: {
        'content-type': 'application/json',
        ...(getAuthToken() ? { authorization: `Bearer ${getAuthToken()}` } : {}),
        ...(options.header || {})
      },
      timeout: 5000,
      success(res) {
        const body = res.data || {}
        if (res.statusCode >= 200 && res.statusCode < 300 && body.ok !== false) {
          resolve(body.data)
          return
        }
        reject(new Error(body.message || '接口请求失败'))
      },
      fail(error) {
        reject(error)
      }
    })
  })
}

function normalizeProduct(product) {
  return {
    desc: product.serviceScope || '',
    tags: [product.platform, product.type].filter(Boolean),
    guarantee: product.type === '保险箱' ? '包损' : product.type === '陪玩' ? '教学' : '不包损',
    duration: product.type === '陪玩' ? '60 分钟' : '预计 1-2 小时',
    requirement: '',
    riskRule: '',
    refundRule: '未派单前可申请退款，服务开始后按实际履约进度处理。',
    afterSaleRule: '服务完成后 24 小时内可提交售后，需提供订单号和问题描述。',
    faq: ['多久能开始？通常 10 分钟内完成派单。', '能预约吗？支持备注期望时间，客服会确认。'],
    ...product
  }
}

function getProducts() {
  return products.map(normalizeProduct)
}

function getProductById(id) {
  return normalizeProduct(products.find(item => String(item.id) === String(id)) || products[0])
}

function decorateWorker(worker) {
  const safeWorker = {
    avatarText: worker.codeName ? worker.codeName.slice(0, 1) : '护',
    tags: [],
    maps: [],
    platforms: [],
    serviceTypes: ['护航'],
    difficulties: ['普通', '机密'],
    intro: worker.internalRemark || '平台认证护航人员，支持指定下单和后台派单。',
    bio: worker.internalRemark || '平台认证护航人员，服务记录由后台留存。',
    role: Array.isArray(worker.tags) ? worker.tags.join(' / ') : '护航',
    selectionNotice: '支付后将优先由该护航接单，超时未接可改派或退款。',
    favorite: false,
    ...worker
  }
  if (!Array.isArray(safeWorker.tags)) safeWorker.tags = []
  if (!Array.isArray(safeWorker.maps)) safeWorker.maps = []
  if (!Array.isArray(safeWorker.platforms)) safeWorker.platforms = []
  if (!Array.isArray(safeWorker.serviceTypes)) safeWorker.serviceTypes = ['护航']
  if (!Array.isArray(safeWorker.difficulties)) safeWorker.difficulties = ['普通', '机密']
  const canOrder = worker.status === '可接单' && worker.canBeSelected
  const canReserve = worker.status === '可预约'
  return {
    ...safeWorker,
    tagsText: safeWorker.tags.join(' / '),
    mapsText: safeWorker.maps.join(' / '),
    platformsText: safeWorker.platforms.join(' / '),
    serviceTypesText: safeWorker.serviceTypes.join(' / '),
    difficultiesText: safeWorker.difficulties.join(' / '),
    canOrder,
    canReserve,
    actionDisabled: !canOrder,
    actionText: canOrder ? '指定' : canReserve ? '预约' : '详情'
  }
}

function getWorkers() {
  return workers.map(decorateWorker)
}

function getWorkerById(id) {
  return decorateWorker(workers.find(item => String(item.id) === String(id)) || workers[0])
}

function fetchProducts() {
  return request('/api/products').then(list => list.map(normalizeProduct))
}

function fetchProductById(id) {
  return request(`/api/products/${id}`).then(normalizeProduct)
}

function fetchWorkers() {
  return request('/api/workers').then(list => list.map(decorateWorker))
}

function fetchWorkerById(id) {
  return request(`/api/workers/${id}`).then(decorateWorker)
}

function loginWithWechatCode(code) {
  return request('/api/auth/wechat-login', {
    method: 'POST',
    data: { code }
  }).then(session => {
    setAuthSession(session)
    return session
  })
}

function getFilterConfig() {
  return {
    categories,
    platforms,
    modes,
    priceRanges,
    sortOptions,
    workerStatuses,
    workerMaps,
    workerDifficulties,
    workerSortOptions
  }
}

function getOrderStatuses() {
  return orderStatuses
}

function getProgressSteps() {
  return progressSteps
}

function normalizeOrder(order) {
  const selectedWorker = order.selectedWorker ? {
    ...order.selectedWorker,
    reserve: order.dispatchType === 'reservation'
  } : null
  return {
    id: order.id,
    productId: order.productId,
    product: order.product ? normalizeProduct(order.product) : null,
    name: order.productName,
    amount: order.amount,
    status: order.status,
    time: order.createdAt || '',
    paidAt: order.paidAt || '',
    dispatchType: order.dispatchType,
    selectedWorker,
    workerAcceptDeadline: selectedWorker ? '5 分钟内' : '',
    worker: order.assignedWorker ? order.assignedWorker.codeName : selectedWorker ? `${selectedWorker.codeName} 待接单` : '待分配',
    gameInfo: {
      wechat: order.contact ? order.contact.wechatName : '',
      gameName: order.contact ? order.contact.gameName : '',
      gameId: order.contact ? order.contact.gameId : '',
      remark: order.contact ? order.contact.remark : '',
      demand: order.contact ? order.contact.demand : '',
      platform: order.contact ? order.contact.platform : '',
      mode: order.contact ? order.contact.mode : '',
      serviceTime: order.contact ? order.contact.serviceTime : ''
    },
    logs: order.logs || [],
    raw: order
  }
}

function fetchOrders(status) {
  const query = `${status && status !== '全部' ? `status=${encodeURIComponent(status)}` : ''}`
  return request(`/api/orders?${query}`).then(list => list.map(normalizeOrder))
}

function fetchOrderById(id) {
  return request(`/api/orders/${id}`).then(normalizeOrder)
}

function createOrder({ product, form, demand, platform, mode, serviceTime, selectedWorker, reserveWorker }) {
  const payload = {
    productId: product.id,
    selectedWorkerId: selectedWorker ? selectedWorker.id : '',
    reserveWorker: !!reserveWorker,
    contact: {
      wechatName: form.wechat,
      gameName: form.gameName,
      gameId: form.gameId,
      remark: form.remark || '',
      demand,
      platform,
      mode,
      serviceTime
    }
  }
  return request('/api/orders', {
    method: 'POST',
    data: payload
  }).then(normalizeOrder)
}

function preparePayment(orderId) {
  return request(`/api/orders/${orderId}/payment`, {
    method: 'POST'
  })
}

function updateOrderStatus(id, status, note) {
  return request(`/api/orders/${id}/status`, {
    method: 'POST',
    data: { status, note }
  }).then(normalizeOrder)
}

module.exports = {
  getProducts,
  getProductById,
  fetchProducts,
  fetchProductById,
  getWorkers,
  getWorkerById,
  fetchWorkers,
  fetchWorkerById,
  loginWithWechatCode,
  getFilterConfig,
  getOrderStatuses,
  getProgressSteps,
  fetchOrders,
  fetchOrderById,
  createOrder,
  preparePayment,
  updateOrderStatus
}
