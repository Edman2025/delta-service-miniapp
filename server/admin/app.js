const state = {
  token: localStorage.getItem('delta_admin_token') || '',
  view: 'dashboard',
  workers: [],
  user: null,
  permissions: [],
  logPage: 1,
  logHasNext: false,
  logLimit: '200',
  logExporting: false,
  logActionOptions: [],
  logTargetTypeOptions: [],
  logOptionsCache: []
}

const LOG_OPTIONS_TTL_MS = 60 * 1000
const ADMIN_API_TIMEOUT_MS = 15000

const titles = {
  dashboard: ['数据看板', '实时查看订单、派单和服务人员状态。'],
  orders: ['订单派单', '处理待派单、指定打手、状态流转和异常订单。'],
  workers: ['打手管理', '维护接单状态、展示状态和服务能力。'],
  products: ['商品管理', '维护商品上下架、价格和基础服务信息。'],
  finance: ['财务流水', '查看支付流水并支持导出与线下退款操作。'],
  monitoring: ['系统监控', '查看服务健康、支付回调告警、备份状态和异常订单。'],
  logs: ['操作日志', '追踪后台关键操作，方便审计和售后复盘。'],
  admins: ['管理员', '维护后台账号、角色和启停状态。']
}

const viewPermissions = {
  dashboard: 'dashboard:read',
  orders: 'orders:read',
  workers: 'workers:read',
  products: 'products:read',
  finance: 'payments:read',
  monitoring: 'dashboard:read',
  logs: 'logs:read',
  admins: 'admins:write'
}

function $(id) {
  return document.getElementById(id)
}

async function api(path, options = {}) {
  const data = await apiRequest(path, options, { returnFull: false, timeoutMs: ADMIN_API_TIMEOUT_MS })
  return data
}

async function apiResponse(path, options = {}) {
  return apiRequest(path, options, { returnFull: true, timeoutMs: ADMIN_API_TIMEOUT_MS })
}

async function apiResponseWithRetry(path, options = {}, options2 = {}) {
  return apiRequest(path, options, {
    returnFull: true,
    timeoutMs: ADMIN_API_TIMEOUT_MS,
    ...options2
  })
}

function formatRetryMessage(prefix, attempt, maxAttempt) {
  return `${prefix}（重试 ${attempt}/${maxAttempt}）`
}

function mergeJsonHeaders(options = {}) {
  return {
    'content-type': 'application/json',
    authorization: state.token ? `Bearer ${state.token}` : '',
    ...(options.headers || {})
  }
}

async function apiRequest(path, options = {}, opts = {}) {
  const { returnFull = false, timeoutMs = ADMIN_API_TIMEOUT_MS, ...retryOpts } = opts
  const response = await apiRequestWithRetry(path, {
    ...options,
    headers: mergeJsonHeaders(options)
  }, timeoutMs, retryOpts)
  return returnFull ? response : response.data
}

async function apiRequestWithRetry(path, options = {}, timeoutMs, opts = {}) {
  const { onRetry, maxAttempts = 3 } = opts
  let lastError
  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    try {
      return await fetchJson(path, options, timeoutMs)
    } catch (error) {
      lastError = error
      if (attempt >= maxAttempts) break
      if (typeof onRetry === 'function') onRetry(attempt, maxAttempts, error)
      const delayMs = 250 * attempt
      await sleep(delayMs)
    }
  }
  throw lastError
}

async function fetchJson(path, options = {}, timeoutMs = ADMIN_API_TIMEOUT_MS) {
  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), timeoutMs)
  try {
    const response = await fetch(path, {
      ...options,
      signal: options.signal || controller.signal
    })
    clearTimeout(timeout)
    const data = await response.json()
    if (!response.ok || data.ok === false) throw new Error(data.message || '请求失败')
    return data
  } catch (error) {
    clearTimeout(timeout)
    if (error.name === 'AbortError') throw new Error('请求超时')
    if (error instanceof TypeError && error.message.includes('fetch')) {
      throw new Error('网络错误')
    }
    throw error
  }
}

function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms))
}

function setView(view) {
  if (!can(viewPermissions[view])) return
  state.view = view
  document.querySelectorAll('.nav').forEach(item => item.classList.toggle('active', item.dataset.view === view))
  document.querySelectorAll('.view').forEach(item => item.classList.toggle('hidden', item.id !== view))
  $('viewTitle').textContent = titles[view][0]
  $('viewDesc').textContent = titles[view][1]
  loadView()
}

function can(permission) {
  return state.permissions.includes('*') || state.permissions.includes(permission)
}

function applyPermissions() {
  document.querySelectorAll('.nav').forEach(item => {
    item.classList.toggle('hidden', !can(viewPermissions[item.dataset.view]))
  })
  if (!can(viewPermissions[state.view])) {
    const first = Object.keys(viewPermissions).find(view => can(viewPermissions[view]))
    if (first) state.view = first
  }
}

function statusClass(status) {
  return ['已取消', '售后中', '忙碌'].includes(status) ? 'pill danger' : 'pill'
}

function escapeHtml(value) {
  const text = value == null ? '' : String(value)
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

function escapeHtmlAttr(value) {
  return escapeHtml(value).replace(/`/g, '&#96;')
}

function escapeForRegex(value) {
  return String(value || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

function getLogOptionsCacheKey(keyword, fromAt, toAt) {
  return `${keyword}||${fromAt || ''}||${toAt || ''}`
}

async function getLogFilterOptions(keyword, fromAt, toAt, options = {}) {
  const { onRetry } = options
  const key = getLogOptionsCacheKey(keyword, fromAt, toAt)
  const now = Date.now()
  const cacheItem = state.logOptionsCache.find(item => item.key === key)
  if (cacheItem && cacheItem.expiresAt > now && cacheItem.value) {
    return cacheItem.value
  }
  if (cacheItem && cacheItem.promise) {
    return cacheItem.promise
  }
  const url = new URLSearchParams({
    keyword,
    fromAt,
    toAt
  })
  const request = apiResponseWithRetry(`/api/admin/logs/options?${url.toString()}`, {}, {
    onRetry
  })
    .then(result => {
      const next = {
        actionOptions: Array.isArray(result?.data?.actionOptions) ? result.data.actionOptions : [],
        targetTypeOptions: Array.isArray(result?.data?.targetTypeOptions) ? result.data.targetTypeOptions : []
      }
      state.logOptionsCache = state.logOptionsCache
        .filter(item => item.key !== key)
        .filter(item => item.expiresAt === 0 || item.expiresAt > now)
      state.logOptionsCache.push({
        key,
        value: next,
        expiresAt: Date.now() + LOG_OPTIONS_TTL_MS
      })
      state.logOptionsCache = state.logOptionsCache
        .filter(item => item.expiresAt === 0 || item.expiresAt > now)
        .slice(-50)
      return next
    })
    .catch(error => {
      state.logOptionsCache = state.logOptionsCache.filter(item => item.key !== key)
      if (cacheItem && cacheItem.value) return cacheItem.value
      return {
        actionOptions: state.logActionOptions,
        targetTypeOptions: state.logTargetTypeOptions,
        error: '筛选项加载失败'
      }
    })
  state.logOptionsCache = state.logOptionsCache.filter(item => item.key !== key)
    .filter(item => item.expiresAt === 0 || item.expiresAt > now)
  state.logOptionsCache.push({ key, promise: request, expiresAt: 0 })
  return request
}

function highlightText(value, keyword) {
  const escaped = escapeHtml(value)
  if (!keyword) return escaped
  const text = escaped
  const re = new RegExp(escapeForRegex(keyword), 'ig')
  return text.replace(re, match => `<span class="log-highlight">${match}</span>`)
}

function actionTagClass(action = '') {
  return String(action).includes('refund') ? 'refund' : 'default'
}

function renderDashboard(data) {
  $('dashboard').innerHTML = `
    <div class="cards">
      <div class="card"><div class="muted">累计收入</div><div class="metric">¥${data.revenue}</div></div>
      <div class="card"><div class="muted">订单总数</div><div class="metric">${data.orderCount}</div></div>
      <div class="card"><div class="muted">待处理派单</div><div class="metric">${data.pendingDispatch}</div></div>
      <div class="card"><div class="muted">售后中</div><div class="metric">${data.afterSale}</div></div>
      <div class="card"><div class="muted">可接单打手</div><div class="metric">${data.workerOnline}</div></div>
    </div>
  `
}

function renderOrders(orders) {
  const workerOptions = state.workers.map(worker => `<option value="${worker.id}">${worker.codeName}</option>`).join('')
  $('orders').innerHTML = `
    <div class="toolbar">
      <select id="orderStatus">
        ${['全部', '待支付', '待派单', '派单中', '已接单', '服务中', '待确认', '已完成', '售后中', '已取消'].map(status => `<option>${status}</option>`).join('')}
      </select>
      <input id="orderKeyword" placeholder="搜索订单号、商品、微信名、游戏 ID">
      <button id="orderSearch">查询</button>
    </div>
    <table>
      <thead><tr><th>订单</th><th>用户信息</th><th>金额/支付</th><th>派单</th><th>状态</th><th>操作</th></tr></thead>
      <tbody>
        ${orders.map(order => `
          <tr>
            <td><strong>${order.id}</strong><br><span class="muted">${order.productName}</span></td>
            <td>${order.contact?.wechatName || '-'}<br><span class="muted">${order.contact?.gameName || ''} ${order.contact?.gameId || ''}</span></td>
            <td>¥${order.amount}<br><span class="muted">${order.paymentStatus}</span></td>
            <td>
              ${order.selectedWorker ? `指定：${order.selectedWorker.codeName}<br>` : ''}
              ${order.assignedWorker ? `实际：${order.assignedWorker.codeName}` : '<span class="muted">未派单</span>'}
            </td>
            <td><span class="${statusClass(order.status)}">${order.status}</span></td>
            <td>
              <div class="row-actions">
                <button data-view-order="${order.id}">详情</button>
              </div>
              <div class="row-actions">
                <select data-worker="${order.id}">${workerOptions}</select>
                <button data-assign="${order.id}">派单</button>
              </div>
              <div class="row-actions">
                <select data-status="${order.id}">
                  ${['待派单', '派单中', '已接单', '服务中', '待确认', '已完成', '售后中', '已取消'].map(status => `<option ${status === order.status ? 'selected' : ''}>${status}</option>`).join('')}
                </select>
                <button data-update-status="${order.id}">改状态</button>
              </div>
            </td>
          </tr>
        `).join('')}
      </tbody>
    </table>
  `
  $('orderSearch').onclick = () => loadOrders()
  document.querySelectorAll('[data-view-order]').forEach(button => {
    button.onclick = () => openOrderDetail(button.dataset.viewOrder)
  })
  document.querySelectorAll('[data-assign]').forEach(button => {
    button.onclick = () => assignOrder(button.dataset.assign)
  })
  document.querySelectorAll('[data-update-status]').forEach(button => {
    button.onclick = () => updateOrderStatus(button.dataset.updateStatus)
  })
}

function renderOrderDetail(order) {
  $('orderModalTitle').textContent = `${order.id} / ${order.productName}`
  $('orderDetail').innerHTML = `
    <div class="detail-grid">
      <section class="panel">
        <h3>订单信息</h3>
        <p><strong>状态</strong><span>${order.status}</span></p>
        <p><strong>支付</strong><span>${order.paymentStatus}</span></p>
        <p><strong>金额</strong><span>¥${order.amount}</span></p>
        <p><strong>创建</strong><span>${order.createdAt || '-'}</span></p>
        <p><strong>支付时间</strong><span>${order.paidAt || '-'}</span></p>
      </section>
      <section class="panel">
        <h3>作战信息</h3>
        <p><strong>微信</strong><span>${order.contact?.wechatName || '-'}</span></p>
        <p><strong>游戏名</strong><span>${order.contact?.gameName || '-'}</span></p>
        <p><strong>游戏 ID</strong><span>${order.contact?.gameId || '-'}</span></p>
        <p><strong>平台</strong><span>${order.contact?.platform || '-'}</span></p>
        <p><strong>模式</strong><span>${order.contact?.mode || '-'}</span></p>
        <p><strong>时间</strong><span>${order.contact?.serviceTime || '-'}</span></p>
        <p><strong>备注</strong><span>${order.contact?.remark || '-'}</span></p>
      </section>
      <section class="panel">
        <h3>派单</h3>
        <p><strong>方式</strong><span>${order.dispatchType}</span></p>
        <p><strong>指定</strong><span>${order.selectedWorker?.codeName || '-'}</span></p>
        <p><strong>实际</strong><span>${order.assignedWorker?.codeName || '-'}</span></p>
      </section>
      <section class="panel">
        <h3>商品规则</h3>
        <p><strong>服务</strong><span>${order.productSnapshot?.serviceScope || '-'}</span></p>
        <p><strong>要求</strong><span>${order.productSnapshot?.requirement || '-'}</span></p>
        <p><strong>风险</strong><span>${order.productSnapshot?.riskRule || '-'}</span></p>
      </section>
    </div>
    <section class="panel note-panel">
      <h3>内部备注</h3>
      <form id="noteForm" class="note-form">
        <textarea id="noteContent" placeholder="填写客服备注、异常说明或处理结论"></textarea>
        <button type="submit">添加备注</button>
      </form>
      <div class="timeline">
        ${(order.internalNotes || []).map(note => `
          <div class="timeline-item">
            <strong>${note.actor}</strong>
            <span>${note.createdAt}</span>
            <p>${note.content}</p>
          </div>
        `).join('') || '<p class="muted">暂无内部备注</p>'}
      </div>
    </section>
    <section class="panel">
      <h3>服务日志</h3>
      <div class="timeline">
        ${(order.logs || []).map(log => `
          <div class="timeline-item">
            <strong>${log.time}</strong>
            <p>${log.text}</p>
          </div>
        `).join('') || '<p class="muted">暂无服务日志</p>'}
      </div>
    </section>
  `
  $('noteForm').onsubmit = event => {
    event.preventDefault()
    addOrderNote(order.id)
  }
}

function renderWorkers(workers) {
  $('workers').innerHTML = `
    <form class="toolbar admin-create" id="workerCreate">
      <input id="workerCodeName" placeholder="新打手代号">
      <select id="workerLevel">
        ${['S级', 'A级', '教练', '新人'].map(level => `<option>${level}</option>`).join('')}
      </select>
      <select id="workerStatus">
        ${['可预约', '可接单', '忙碌', '休息'].map(status => `<option>${status}</option>`).join('')}
      </select>
      <input id="workerHourPrice" type="number" min="0" placeholder="时薪">
      <button type="submit">新增打手</button>
    </form>
    <table>
      <thead><tr><th>代号</th><th>等级</th><th>接单设置</th><th>能力标签</th><th>指标</th><th>备注</th><th>状态</th><th>操作</th></tr></thead>
      <tbody>
        ${workers.map(worker => `
          <tr>
            <td><input data-worker-codeName="${worker.id}" value="${worker.codeName}"><br><span class="muted">${worker.id}</span></td>
            <td><input data-worker-level="${worker.id}" value="${worker.level}"></td>
            <td>
              <div class="stack">
                <label>平台</label>
                <input data-worker-platforms="${worker.id}" value="${(worker.platforms || []).join(',')}">
                <label>地图</label>
                <input data-worker-maps="${worker.id}" value="${(worker.maps || []).join(',')}">
                <label>可接单</label>
                <select data-worker-selected="${worker.id}">
                  <option value="true" ${worker.canBeSelected ? 'selected' : ''}>是</option>
                  <option value="false" ${!worker.canBeSelected ? 'selected' : ''}>否</option>
                </select>
              </div>
            </td>
            <td>
              <div class="stack">
                <label>标签</label>
                <input data-worker-tags="${worker.id}" value="${(worker.tags || []).join('、')}">
                <label>时薪</label>
                <input data-worker-hour-price="${worker.id}" type="number" value="${worker.hourPrice}">
              </div>
            </td>
            <td>
              <div class="stack">
                <label>评分</label>
                <input data-worker-rating="${worker.id}" value="${worker.rating || ''}">
                <label>接单数</label>
                <input data-worker-served="${worker.id}" type="number" value="${worker.servedCount || 0}">
              </div>
            </td>
            <td><textarea data-worker-remark="${worker.id}" rows="4">${worker.internalRemark || ''}</textarea></td>
            <td><span class="${statusClass(worker.status)}">${worker.status}</span></td>
            <td class="row-actions">
              <select data-worker-status="${worker.id}">
                ${['可接单', '可预约', '忙碌', '下线', '封禁'].map(status => `<option ${status === worker.status ? 'selected' : ''}>${status}</option>`).join('')}
              </select>
              <button data-save-worker="${worker.id}">保存</button>
            </td>
          </tr>
        `).join('')}
      </tbody>
    </table>
  `
  $('workerCreate').onsubmit = event => {
    event.preventDefault()
    createWorker()
  }
  document.querySelectorAll('[data-save-worker]').forEach(button => {
    button.onclick = () => saveWorkerStatus(button.dataset.saveWorker)
  })
}

function renderProducts(products) {
  $('products').innerHTML = `
    <form class="toolbar admin-create" id="productCreate">
      <input id="productName" placeholder="新商品名称">
      <select id="productType">
        ${['护航', '任务', '保险箱', '陪玩指导', '活动任务'].map(type => `<option>${type}</option>`).join('')}
      </select>
      <select id="productPlatform">
        ${['端游', '手游'].map(platform => `<option>${platform}</option>`).join('')}
      </select>
      <input id="productPrice" type="number" min="0" placeholder="价格">
      <button type="submit">新增商品</button>
    </form>
    <table>
      <thead><tr><th>商品</th><th>分类</th><th>价格</th><th>状态</th><th>销量</th><th>规则</th><th>操作</th></tr></thead>
      <tbody>
        ${products.map(product => `
          <tr>
            <td><input data-product-name="${product.id}" value="${product.name}"><br><span class="muted">ID ${product.id}</span></td>
            <td>
              <div class="stack">
                <label>类型</label>
                <input data-product-type="${product.id}" value="${product.type}">
                <label>平台</label>
                <input data-product-platform="${product.id}" value="${product.platform}">
                <label>模式</label>
                <input data-product-mode="${product.id}" value="${product.mode}">
                <label>图片</label>
                <input data-product-image="${product.id}" value="${product.image || ''}">
              </div>
            </td>
            <td><input data-price="${product.id}" value="${product.price}" type="number" min="0"></td>
            <td class="row-actions">
              <select data-product-status="${product.id}">
                ${['上架', '下架'].map(status => `<option ${status === product.status ? 'selected' : ''}>${status}</option>`).join('')}
              </select>
            </td>
            <td><input data-product-sales="${product.id}" value="${product.sales || ''}"></td>
            <td>
              <div class="stack">
                <label>服务范围</label>
                <textarea data-product-scope="${product.id}" rows="2">${product.serviceScope || ''}</textarea>
                <label>要求</label>
                <textarea data-product-requirement="${product.id}" rows="2">${product.requirement || ''}</textarea>
                <label>风险</label>
                <textarea data-product-risk="${product.id}" rows="2">${product.riskRule || ''}</textarea>
              </div>
              <button data-save-product="${product.id}">保存</button>
            </td>
          </tr>
        `).join('')}
      </tbody>
    </table>
  `
  $('productCreate').onsubmit = event => {
    event.preventDefault()
    createProduct()
  }
  document.querySelectorAll('[data-save-product]').forEach(button => {
    button.onclick = () => saveProduct(button.dataset.saveProduct)
  })
}

function renderLogs(logs, options = {}) {
  const actionOptions = options.actionOptions || []
  const targetTypeOptions = options.targetTypeOptions || []
  const optionLoadError = options.optionLoadError || ''
  const currentAction = options.action || '全部'
  const currentTargetType = options.targetType || '全部'
  const keyword = options.keyword || ''
  const fromAt = options.fromAt || ''
  const toAt = options.toAt || ''
  const page = options.page || 1
  const limit = String(options.limit || state.logLimit || '200')
  const hasNext = options.hasNext || false
  const pageText = `第 ${page} 页`
  $('logs').innerHTML = `
    <div class="toolbar toolbar-logs">
      <input id="logKeyword" placeholder="搜索操作者、动作、对象、详情或日志ID" value="${escapeHtml(keyword)}">
      <input id="logFromAt" type="datetime-local" value="${escapeHtmlAttr(fromAt)}">
      <input id="logToAt" type="datetime-local" value="${escapeHtmlAttr(toAt)}">
      <select id="logLimit">
        ${['50', '100', '200', '500'].map(item => `<option value="${item}"${item === limit ? ' selected' : ''}>${item} /页</option>`).join('')}
      </select>
      <select id="logAction">
        <option value="全部">全部动作</option>
        ${optionLoadError ? `<option value="" disabled>筛选项加载失败</option>` : ''}
        ${actionOptions.map(item => `<option value="${escapeHtml(item)}"${item === currentAction ? ' selected' : ''}>${escapeHtml(item)}</option>`).join('')}
      </select>
      <select id="logTargetType">
        <option value="全部">全部对象</option>
        ${optionLoadError ? `<option value="" disabled>筛选项加载失败</option>` : ''}
        ${targetTypeOptions.map(item => `<option value="${escapeHtml(item)}"${item === currentTargetType ? ' selected' : ''}>${escapeHtml(item)}</option>`).join('')}
      </select>
      <button id="logSearch">查询</button>
      <button id="logExport" ${state.logExporting ? 'disabled' : ''}>${state.logExporting ? '导出中...' : '导出CSV'}</button>
      <button id="logPrevPage" ${page === 1 ? 'disabled' : ''}>上一页</button>
      <span class="log-page-label">${pageText}</span>
      <button id="logNextPage" ${!hasNext ? 'disabled' : ''}>下一页</button>
    </div>
    <table>
      <thead><tr><th>时间</th><th>操作者</th><th>动作</th><th>对象</th><th>详情</th></tr></thead>
      <tbody>
        ${logs.map(log => `
          <tr class="log-row log-action-${actionTagClass(log.action)}">
            <td>${escapeHtml(log.createdAt || '-')}</td>
            <td>${highlightText(log.actor, keyword)}</td>
            <td>${highlightText(log.action, keyword)}</td>
            <td>${highlightText(`${log.targetType} ${log.targetId}`, keyword)}</td>
            <td>${highlightText(log.detail, keyword)}</td>
          </tr>
        `).join('')}
        ${logs.length ? '' : '<tr><td colspan="5" class="muted">暂无日志</td></tr>'}
      </tbody>
    </table>
  `
  $('logSearch').onclick = () => loadLogs()
  $('logExport').onclick = () => exportLogs()
  $('logLimit').onchange = () => {
    state.logLimit = $('logLimit').value
    loadLogs(1)
  }
  $('logPrevPage').onclick = () => {
    if (state.logPage > 1) {
      loadLogs(state.logPage - 1)
    }
  }
  $('logNextPage').onclick = () => {
    if (state.logHasNext) {
      loadLogs(state.logPage + 1)
    }
  }
  document.getElementById('logKeyword').addEventListener('keydown', event => {
    if (event.key === 'Enter') {
      loadLogs()
    }
  })
}

function escapeCsv(value) {
  const text = value == null ? '' : String(value)
  if (text.includes('"') || text.includes(',') || text.includes('\n')) {
    return `"${text.replace(/"/g, '""')}"`
  }
  return text
}

function renderFinance(payments) {
  const canRefund = can('payments:write')
  $('finance').innerHTML = `
    <div class="toolbar toolbar-finance">
      <input id="financeKeyword" placeholder="搜索支付单号 / 订单号">
      <select id="financeStatus">
        ${['全部', '待支付', '待支付中', '已支付', '退款中', '失败', '已关闭', '已退款'].map(status => `<option>${status}</option>`).join('')}
      </select>
      <select id="financeRefundStatus">
        <option value="全部">全部退款状态</option>
        <option value="待处理">仅待处理</option>
      </select>
      <button id="financeSearch">查询</button>
      <button id="financeExport">导出CSV</button>
    </div>
    <table>
      <thead><tr><th>时间</th><th>支付单号</th><th>订单号</th><th>金额</th><th>状态</th><th>交易号</th><th>预支付包</th><th>退款状态</th><th>退款金额</th><th>退款原因</th><th>处理人</th><th>处理时间</th><th>退款时间线</th><th>操作</th></tr></thead>
      <tbody>
        ${payments.map(payment => `
          ${(() => {
            const refund = payment.refund || {}
            const refundOperator = refund.completedBy || refund.rejectedBy || refund.requestedBy || '-'
            const refundTime = refund.completedAt || refund.rejectedAt || refund.requestedAt || '-'
            const refundAmount = refund.amount == null ? '-' : `¥${refund.amount}`
            const refundStatus = refund.status || '-'
            const refundReason = refund.reason || '-'
            const refundTimeline = Array.isArray(refund.timeline) ? refund.timeline : []
            const refundTimelineText = refundTimeline.map(item => `${item.time || ''} ${item.actor || '-'} ${item.action || ''} ${item.detail || ''}`).join('；')
            const refundTimelinePreview = refundTimeline.length ? `${refundTimeline[0].action || ''} / ${refundTimeline[0].time || ''}` : '-'
            return `
          <tr>
            <td>${payment.createdAt || '-'}</td>
            <td>${payment.id}</td>
            <td>${payment.orderId}</td>
            <td>¥${payment.amount}</td>
            <td><span class="${statusClass(payment.status)}">${payment.status}</span></td>
            <td>${payment.transactionId || '-'}</td>
            <td>${payment.prepayPackage || '-'}</td>
            <td>${refundStatus}</td>
            <td>${refundAmount}</td>
            <td class="cell-ellipsis" title="${refundReason}">${refundReason}</td>
            <td>${refundOperator}</td>
            <td>${refundTime}</td>
            <td class="cell-ellipsis" title="${refundTimelineText}">
              <span>${refundTimelinePreview}</span>
              <button data-refund-timeline="${payment.id}" ${refundTimeline.length ? '' : 'disabled'}>查看</button>
            </td>
            <td>
              <div class="row-actions">
                <button data-refund="${payment.id}" ${!canRefund || payment.status !== '已支付' ? 'disabled' : ''}>发起微信退款</button>
                <button data-refund-complete="${payment.id}" ${!canRefund || payment.status !== '退款中' || !['待处理', '异常'].includes(refund.status) ? 'disabled' : ''}>人工确认</button>
                <button data-refund-reject="${payment.id}" ${!canRefund || payment.status !== '退款中' || !['待处理', '异常'].includes(refund.status) ? 'disabled' : ''}>人工驳回</button>
              </div>
            </td>
          </tr>
            `
          })()}
        `).join('')}
      </tbody>
    </table>
  `
  $('financeExport').onclick = () => exportPayments(payments)
  $('financeSearch').onclick = () => loadFinance()
  document.querySelectorAll('[data-refund]').forEach(button => {
    button.onclick = () => refundPayment(button.dataset.refund)
  })
  document.querySelectorAll('[data-refund-complete]').forEach(button => {
    button.onclick = () => completeRefund(button.dataset.refundComplete)
  })
  document.querySelectorAll('[data-refund-reject]').forEach(button => {
    button.onclick = () => rejectRefund(button.dataset.refundReject)
  })
  document.querySelectorAll('[data-refund-timeline]').forEach(button => {
    button.onclick = () => showRefundTimeline(button.dataset.refundTimeline)
  })
}

function formatBytes(value) {
  const size = Number(value || 0)
  if (size < 1024) return `${size} B`
  if (size < 1024 * 1024) return `${(size / 1024).toFixed(1)} KB`
  if (size < 1024 * 1024 * 1024) return `${(size / 1024 / 1024).toFixed(1)} MB`
  return `${(size / 1024 / 1024 / 1024).toFixed(1)} GB`
}

function renderMonitoring(snapshot) {
  const alerts = Array.isArray(snapshot.alerts) ? snapshot.alerts : []
  const metrics = snapshot.metrics || {}
  const backup = snapshot.backup || {}
  const runtime = snapshot.runtime || {}
  const db = snapshot.db || {}
  $('monitoring').innerHTML = `
    <div class="monitor-head ${snapshot.status === 'ok' ? 'ok' : 'warning'}">
      <div>
        <div class="monitor-status">${snapshot.status === 'ok' ? '系统正常' : '需要关注'}</div>
        <p class="muted">更新时间：${escapeHtml(snapshot.generatedAt || '-')}</p>
      </div>
      <button id="monitorRefresh" type="button">刷新监控</button>
    </div>
    <div class="cards monitor-cards">
      <div class="card"><div class="muted">数据库</div><div class="metric">${db.ok ? '正常' : '异常'}</div><p class="muted">${escapeHtml(db.type || '-')}</p></div>
      <div class="card"><div class="muted">支付回调失败(24h)</div><div class="metric">${metrics.failedPayNotify24h || 0}</div><p class="muted">微信支付通知</p></div>
      <div class="card"><div class="muted">退款回调失败(24h)</div><div class="metric">${metrics.failedRefundNotify24h || 0}</div><p class="muted">微信退款通知</p></div>
      <div class="card"><div class="muted">待支付超30分钟</div><div class="metric">${metrics.pendingPaymentOver30m || 0}</div><p class="muted">需用户继续支付或取消</p></div>
      <div class="card"><div class="muted">已支付待派单超30分钟</div><div class="metric">${metrics.paidPendingDispatchOver30m || 0}</div><p class="muted">需运营派单</p></div>
    </div>
    <div class="panel monitor-section">
      <h2>当前告警</h2>
      ${alerts.length ? `<ul class="alert-list">${alerts.map(item => `<li>${escapeHtml(item)}</li>`).join('')}</ul>` : '<p class="muted">暂无告警。</p>'}
    </div>
    <div class="panel monitor-section">
      <h2>备份状态</h2>
      <div class="kv-grid">
        <p><strong>状态</strong><span>${backup.ok ? '正常' : '异常'}</span></p>
        <p><strong>最近备份</strong><span>${escapeHtml(backup.createdAt || '-')}</span></p>
        <p><strong>文件</strong><span>${escapeHtml(backup.file || backup.path || '-')}</span></p>
        <p><strong>大小</strong><span>${formatBytes(backup.size)}</span></p>
        <p><strong>SHA256</strong><span>${escapeHtml(backup.sha256 || '-')}</span></p>
        <p><strong>目录</strong><span>${escapeHtml(backup.backupDir || '-')}</span></p>
      </div>
    </div>
    <div class="panel monitor-section">
      <h2>运行时</h2>
      <div class="kv-grid">
        <p><strong>环境</strong><span>${escapeHtml(runtime.nodeEnv || '-')}</span></p>
        <p><strong>进程</strong><span>${runtime.pid || '-'}</span></p>
        <p><strong>运行时长</strong><span>${runtime.uptimeSeconds || 0}s</span></p>
        <p><strong>内存RSS</strong><span>${formatBytes(runtime.memory && runtime.memory.rss)}</span></p>
        <p><strong>订单数</strong><span>${metrics.orderCount || 0}</span></p>
        <p><strong>支付流水</strong><span>${metrics.paymentCount || 0}</span></p>
      </div>
    </div>
  `
  $('monitorRefresh').onclick = () => loadView()
}

function exportPayments(payments) {
  const csv = [
    '支付单号,订单号,金额,状态,交易号,预支付包,渠道,创建时间,支付时间,退款状态,退款金额,退款原因,退款处理人,退款处理时间,退款备注,退款时间线',
    ...payments.map(payment => [
      escapeCsv(payment.id),
      escapeCsv(payment.orderId),
      escapeCsv(payment.amount),
      escapeCsv(payment.status),
      escapeCsv(payment.transactionId || ''),
      escapeCsv(payment.prepayPackage || ''),
      escapeCsv(payment.channel || ''),
      escapeCsv(payment.createdAt || ''),
      escapeCsv(payment.paidAt || ''),
      escapeCsv((payment.refund && payment.refund.status) || ''),
      escapeCsv(payment.refund && payment.refund.amount == null ? '' : payment.refund.amount),
      escapeCsv(payment.refund && payment.refund.reason ? payment.refund.reason : ''),
      escapeCsv(payment.refund && (payment.refund.completedBy || payment.refund.rejectedBy || payment.refund.requestedBy) || ''),
      escapeCsv(payment.refund && (payment.refund.completedAt || payment.refund.rejectedAt || payment.refund.requestedAt) || ''),
      escapeCsv(payment.refund && payment.refund.note || ''),
      escapeCsv((Array.isArray(payment.refund && payment.refund.timeline) ? payment.refund.timeline : []).map(item => `${item.time || ''}|${item.action || ''}|${item.actor || ''}|${item.detail || ''}`).join(' || '))
    ].join(','))
  ].join('\n')
  const blob = new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8;' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = `payments-${Date.now()}.csv`
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  URL.revokeObjectURL(url)
}

function normalizePaymentKeyword(payment, keyword) {
  if (!keyword) return true
  const id = String(payment.id || '')
  const orderId = String(payment.orderId || '')
  const txId = String(payment.transactionId || '')
  return id.includes(keyword) || orderId.includes(keyword) || txId.includes(keyword)
}

async function refundPayment(paymentId) {
  if (!can('payments:write')) {
    alert('当前账号无退款权限')
    return
  }
  try {
    const payments = await api('/api/admin/payments')
    const payment = payments.find(item => item.id === paymentId)
    if (!payment) {
      alert('未找到对应支付单')
      return
    }
    if (!['已支付', '退款中'].includes(payment.status)) {
      alert('该支付单当前状态不可发起退款')
      return
    }
    const amountText = prompt(`请输入退款金额（默认 ${payment.amount}）：`, String(payment.amount))
    if (amountText === null) return
    const amount = Number(amountText)
    if (!Number.isFinite(amount) || amount <= 0) {
      alert('退款金额必须是大于 0 的数字')
      return
    }
    if (amount > Number(payment.amount)) {
      alert('退款金额不能大于支付金额')
      return
    }
    const reason = prompt('请输入退款原因（选填）', '') || ''
    const confirmed = confirm(`确认发起“${payment.id}”的退款，金额 ${amount} 元？`)
    if (!confirmed) return
    const result = await api(`/api/admin/payments/${payment.id}/refund`, {
      method: 'POST',
      body: JSON.stringify({ amount, reason })
    })
    alert(`已提交微信退款（支付单号：${result.id}，状态：${result.status}）`)
    loadFinance()
  } catch (error) {
    alert(error.message)
  }
}

async function completeRefund(paymentId) {
  if (!can('payments:write')) {
    alert('当前账号无退款权限')
    return
  }
  const note = prompt('请输入退款完成说明（选填）', '') || ''
  const confirmed = confirm('确认将当前退款单标记为已完成？')
  if (!confirmed) return
  try {
    const result = await api(`/api/admin/payments/${paymentId}/refund/complete`, {
      method: 'POST',
      body: JSON.stringify({ note })
    })
    alert(`退款已完成（支付单号：${result.id}）`)
    loadFinance()
  } catch (error) {
    alert(error.message)
  }
}

async function rejectRefund(paymentId) {
  if (!can('payments:write')) {
    alert('当前账号无退款权限')
    return
  }
  const reason = prompt('请输入驳回原因', '') || ''
  if (!reason) {
    const confirmed = confirm('未填写驳回原因，是否继续？')
    if (!confirmed) return
  }
  const confirmed = confirm('确认驳回该退款申请？')
  if (!confirmed) return
  try {
    const result = await api(`/api/admin/payments/${paymentId}/refund/reject`, {
      method: 'POST',
      body: JSON.stringify({ reason })
    })
    alert(`退款已驳回（支付单号：${result.id}）`)
    loadFinance()
  } catch (error) {
    alert(error.message)
  }
}

async function showRefundTimeline(paymentId) {
  try {
    const payments = await api('/api/admin/payments')
    const payment = payments.find(item => item.id === paymentId)
    if (!payment) {
      alert('未找到对应支付单')
      return
    }
    const refund = payment.refund || {}
    const timeline = Array.isArray(refund.timeline) ? refund.timeline : []
    if (!timeline.length) {
      alert('暂无退款操作记录')
      return
    }
    const detail = timeline
      .slice()
      .reverse()
      .map(item => `${item.time || '-'} / ${item.action || '-'} / ${item.actor || '-'} / ${item.detail || '-'}`)
      .join('\n')
    alert(`支付单号：${payment.id}\n退款状态：${refund.status || '-'}\n\n${detail}`)
  } catch (error) {
    alert(error.message)
  }
}

function renderAdmins(users) {
  $('admins').innerHTML = `
    <form class="toolbar admin-create" id="adminCreate">
      <input id="adminUsername" placeholder="新管理员账号">
      <select id="adminRole">
        ${['运营', '派单员', '客服', '财务', '超级管理员'].map(role => `<option>${role}</option>`).join('')}
      </select>
      <input id="adminPassword" placeholder="初始密码，至少 10 位" type="password">
      <button type="submit">创建</button>
    </form>
    <table>
      <thead><tr><th>账号</th><th>角色</th><th>状态</th><th>更新时间</th><th>操作</th></tr></thead>
      <tbody>
        ${users.map(user => `
          <tr>
            <td><strong>${user.username}</strong><br><span class="muted">${user.id}</span></td>
            <td>
              <select data-admin-role="${user.id}">
                ${['超级管理员', '运营', '派单员', '客服', '财务'].map(role => `<option ${role === user.role ? 'selected' : ''}>${role}</option>`).join('')}
              </select>
            </td>
            <td><span class="${user.enabled ? 'pill' : 'pill danger'}">${user.enabled ? '启用' : '停用'}</span></td>
            <td>${user.updatedAt || user.createdAt || '-'}</td>
            <td>
              <div class="row-actions">
                <select data-admin-enabled="${user.id}">
                  <option value="true" ${user.enabled ? 'selected' : ''}>启用</option>
                  <option value="false" ${!user.enabled ? 'selected' : ''}>停用</option>
                </select>
                <button data-save-admin="${user.id}">保存</button>
              </div>
              <div class="row-actions">
                <input data-admin-password="${user.id}" placeholder="重置密码">
                <button data-reset-admin="${user.id}">重置</button>
              </div>
            </td>
          </tr>
        `).join('')}
      </tbody>
    </table>
  `
  $('adminCreate').onsubmit = event => {
    event.preventDefault()
    createAdminUser()
  }
  document.querySelectorAll('[data-save-admin]').forEach(button => {
    button.onclick = () => saveAdminUser(button.dataset.saveAdmin)
  })
  document.querySelectorAll('[data-reset-admin]').forEach(button => {
    button.onclick = () => resetAdminPassword(button.dataset.resetAdmin)
  })
}

async function loadOrders() {
  const status = $('orderStatus')?.value || ''
  const keyword = $('orderKeyword')?.value || ''
  const orders = await api(`/api/admin/orders?status=${encodeURIComponent(status)}&keyword=${encodeURIComponent(keyword)}`)
  renderOrders(orders)
}

async function openOrderDetail(orderId) {
  const order = await api(`/api/admin/orders/${orderId}`)
  renderOrderDetail(order)
  $('orderModal').classList.remove('hidden')
}

function closeOrderDetail() {
  $('orderModal').classList.add('hidden')
}

async function addOrderNote(orderId) {
  await api(`/api/admin/orders/${orderId}/notes`, {
    method: 'POST',
    body: JSON.stringify({ content: $('noteContent').value })
  })
  const order = await api(`/api/admin/orders/${orderId}`)
  renderOrderDetail(order)
  loadView()
}

async function loadView() {
  try {
    if (can('workers:read')) state.workers = await api('/api/admin/workers')
    if (state.view === 'dashboard') renderDashboard(await api('/api/admin/summary'))
    if (state.view === 'orders') renderOrders(await api('/api/admin/orders'))
    if (state.view === 'workers') renderWorkers(state.workers)
    if (state.view === 'products') renderProducts(await api('/api/admin/products'))
    if (state.view === 'finance') renderFinance(await api('/api/admin/payments'))
    if (state.view === 'monitoring') renderMonitoring(await api('/api/admin/monitoring'))
    if (state.view === 'logs') loadLogs()
    if (state.view === 'admins') renderAdmins(await api('/api/admin/admin-users'))
  } catch (error) {
    alert(error.message)
  }
}

async function loadLogs(page = 1) {
  const keyword = ($('logKeyword')?.value || '').trim()
  const action = ($('logAction')?.value || '全部')
  const targetType = ($('logTargetType')?.value || '全部')
  const fromAt = ($('logFromAt')?.value || '').trim()
  const toAt = ($('logToAt')?.value || '').trim()
  const resolvedLimit = Number(state.logLimit)
  const limit = Number.isFinite(resolvedLimit) && resolvedLimit > 0 ? Math.floor(resolvedLimit) : 200
  state.logLimit = String(limit)
  const resolvedPage = Number(page)
  const currentPage = Number.isFinite(resolvedPage) && resolvedPage > 0 ? Math.floor(resolvedPage) : 1
  const url = new URLSearchParams({
    limit: String(limit),
    keyword,
    action,
    targetType,
    fromAt,
    toAt,
    page: String(currentPage)
  })
  const logSearchButton = $('logSearch')
  const exportButton = $('logExport')
  if (logSearchButton) {
    logSearchButton.disabled = true
    logSearchButton.textContent = '查询中...'
  }
  if (exportButton && !state.logExporting) {
    exportButton.disabled = true
  }
  try {
    const [logResult, optionsResult] = await Promise.allSettled([
      apiResponse(`/api/admin/logs?${url.toString()}`),
      getLogFilterOptions(keyword, fromAt, toAt, {
        onRetry: (attempt, maxAttempt) => {
          if (logSearchButton) {
            logSearchButton.textContent = formatRetryMessage('查询中', attempt, maxAttempt)
          }
        }
      })
    ])
    if (logResult.status !== 'fulfilled') {
      throw logResult.reason
    }
    const logData = logResult.status === 'fulfilled' ? logResult.value : {}
    const optionData = optionsResult.status === 'fulfilled' ? optionsResult.value : null
    const optionLoadError = optionsResult.status === 'fulfilled' ? (optionsResult.value?.error || '') : '筛选项加载失败'
    const list = Array.isArray(logData?.data) ? logData.data : []
    const meta = logData?.meta || {}
    const actionOptions = Array.isArray(optionData?.actionOptions) && optionData.actionOptions.length
      ? optionData.actionOptions
      : state.logActionOptions
    const targetTypeOptions = Array.isArray(optionData?.targetTypeOptions) && optionData.targetTypeOptions.length
      ? optionData.targetTypeOptions
      : state.logTargetTypeOptions
    if (Array.isArray(optionData?.actionOptions) && optionData.actionOptions.length) {
      state.logActionOptions = optionData.actionOptions
    }
    if (Array.isArray(optionData?.targetTypeOptions) && optionData.targetTypeOptions.length) {
      state.logTargetTypeOptions = optionData.targetTypeOptions
    }
    const pageSize = Number(meta.limit || limit)
    const total = Number(meta.total || 0)
    const metaPage = Number(meta.page || currentPage)
    state.logPage = Number.isFinite(metaPage) && metaPage > 0 ? metaPage : currentPage
    if (Number.isFinite(total) && total > 0) {
      state.logHasNext = state.logPage * pageSize < total
    } else {
      state.logHasNext = list.length === pageSize
    }
    renderLogs(list, {
      keyword,
      action,
      targetType,
      fromAt,
      toAt,
      limit,
      page: state.logPage,
      hasNext: state.logHasNext,
      actionOptions,
      targetTypeOptions,
      optionLoadError
    })
  } finally {
    if (logSearchButton) {
      logSearchButton.disabled = false
      logSearchButton.textContent = '查询'
    }
    if (exportButton && !state.logExporting) {
      exportButton.disabled = false
    }
  }
}

async function exportLogs() {
  if (state.logExporting) return
  const keyword = ($('logKeyword')?.value || '').trim()
  const action = ($('logAction')?.value || '全部')
  const targetType = ($('logTargetType')?.value || '全部')
  const fromAt = ($('logFromAt')?.value || '').trim()
  const toAt = ($('logToAt')?.value || '').trim()
  const pageSize = 500
  const allLogs = []
  let currentPage = 1
  let hasMore = true
  let total = 0
  const params = { keyword, action, targetType, fromAt, toAt }
  state.logExporting = true
  const exportButton = $('logExport')
  if (exportButton) {
    exportButton.disabled = true
    exportButton.textContent = '导出中...'
  }
  try {
    while (hasMore) {
      const url = new URLSearchParams({
        ...params,
        limit: String(pageSize),
        page: String(currentPage)
      })
      const result = await apiResponseWithRetry(`/api/admin/logs?${url.toString()}`, {}, {
        onRetry: (attempt, maxAttempt) => {
          if (exportButton) {
            exportButton.textContent = formatRetryMessage(`导出中... 重试加载第 ${currentPage} 页`, attempt, maxAttempt)
          }
        }
      })
      const list = Array.isArray(result?.data) ? result.data : []
      allLogs.push(...list)
      if (!total) total = Number(result?.meta?.total || 0)
      const resultPage = Number(result?.meta?.page || currentPage)
      const resultLimit = Number(result?.meta?.limit || pageSize)
      if (exportButton) {
        const nextCount = allLogs.length
        if (Number.isFinite(total) && total > 0) {
          exportButton.textContent = `导出中... ${nextCount}/${total}`
        } else {
          exportButton.textContent = `导出中... ${nextCount}`
        }
      }
      if (Number.isFinite(total) && total > 0) {
        hasMore = resultPage * resultLimit < total
      } else {
        hasMore = list.length === pageSize
      }
      currentPage += 1
      if (currentPage > 10000) throw new Error('导出日志页数异常')
      if (!list.length) break
    }

    const csv = [
      '时间,操作者,动作,目标,详情',
      ...allLogs.map(log => [
        escapeCsv(log.createdAt || ''),
        escapeCsv(log.actor || ''),
        escapeCsv(log.action || ''),
        escapeCsv(`${log.targetType || ''} ${log.targetId || ''}`.trim()),
        escapeCsv(log.detail || '')
      ].join(','))
    ].join('\n')
    const blob = new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8;' })
    const downloadUrl = URL.createObjectURL(blob)
    const link = document.createElement('a')
    const stamp = new Date().toISOString().slice(0, 19).replace('T', '_').replace(/:/g, '')
    link.href = downloadUrl
    link.download = `operation-logs-${stamp}.csv`
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
    URL.revokeObjectURL(downloadUrl)
  } catch (error) {
    alert(error.message || '导出日志失败')
  } finally {
    state.logExporting = false
    if (exportButton) {
      exportButton.disabled = false
      exportButton.textContent = '导出CSV'
    }
  }
}

async function loadFinance() {
  const keyword = ($('financeKeyword')?.value || '').trim()
  const status = $('financeStatus')?.value || '全部'
  const refundStatus = $('financeRefundStatus')?.value || '全部'
  const payments = await api('/api/admin/payments')
  const filtered = payments
    .filter(payment => normalizePaymentKeyword(payment, keyword))
    .filter(payment => status === '全部' || payment.status === status)
    .filter(payment => {
      if (refundStatus === '全部') return true
      return payment.status === '退款中' && payment.refund && payment.refund.status === '待处理'
    })
  renderFinance(filtered)
}

async function assignOrder(orderId) {
  const workerId = document.querySelector(`[data-worker="${orderId}"]`).value
  await api(`/api/admin/orders/${orderId}/assign`, { method: 'POST', body: JSON.stringify({ workerId }) })
  loadView()
}

async function updateOrderStatus(orderId) {
  const status = document.querySelector(`[data-status="${orderId}"]`).value
  await api(`/api/admin/orders/${orderId}/status`, { method: 'POST', body: JSON.stringify({ status }) })
  loadView()
}

async function saveWorkerStatus(workerId) {
  const status = document.querySelector(`[data-worker-status="${workerId}"]`).value
  const payload = {
    codeName: document.querySelector(`[data-worker-codeName="${workerId}"]`).value,
    level: document.querySelector(`[data-worker-level="${workerId}"]`).value,
    status,
    platforms: String(document.querySelector(`[data-worker-platforms="${workerId}"]`).value || '')
      .split(',')
      .map(item => item.trim())
      .filter(Boolean),
    maps: String(document.querySelector(`[data-worker-maps="${workerId}"]`).value || '')
      .split(',')
      .map(item => item.trim())
      .filter(Boolean),
    tags: String(document.querySelector(`[data-worker-tags="${workerId}"]`).value || '')
      .split(/[、,]/)
      .map(item => item.trim())
      .filter(Boolean),
    hourPrice: Number(document.querySelector(`[data-worker-hour-price="${workerId}"]`).value || 0),
    rating: document.querySelector(`[data-worker-rating="${workerId}"]`).value,
    servedCount: Number(document.querySelector(`[data-worker-served="${workerId}"]`).value || 0),
    canBeSelected: document.querySelector(`[data-worker-selected="${workerId}"]`).value === 'true',
    internalRemark: document.querySelector(`[data-worker-remark="${workerId}"]`).value
  }
  await api(`/api/admin/workers/${workerId}`, { method: 'PUT', body: JSON.stringify(payload) })
  loadView()
}

async function createWorker() {
  await api('/api/admin/workers', {
    method: 'POST',
    body: JSON.stringify({
      codeName: $('workerCodeName').value,
      level: $('workerLevel').value,
      status: $('workerStatus').value,
      hourPrice: Number($('workerHourPrice').value || 0),
      canBeSelected: $('workerStatus').value === '可接单',
      platforms: ['端游'],
      maps: ['全地图'],
      serviceTypes: ['护航'],
      difficulties: ['普通']
    })
  })
  loadView()
}

async function saveProduct(productId) {
  const payload = {
    name: document.querySelector(`[data-product-name="${productId}"]`).value,
    type: document.querySelector(`[data-product-type="${productId}"]`).value,
    platform: document.querySelector(`[data-product-platform="${productId}"]`).value,
    mode: document.querySelector(`[data-product-mode="${productId}"]`).value,
    image: document.querySelector(`[data-product-image="${productId}"]`).value,
    price: Number(document.querySelector(`[data-price="${productId}"]`).value || 0),
    status: document.querySelector(`[data-product-status="${productId}"]`).value,
    sales: document.querySelector(`[data-product-sales="${productId}"]`).value,
    serviceScope: document.querySelector(`[data-product-scope="${productId}"]`).value,
    requirement: document.querySelector(`[data-product-requirement="${productId}"]`).value,
    riskRule: document.querySelector(`[data-product-risk="${productId}"]`).value
  }
  await api(`/api/admin/products/${productId}`, { method: 'PUT', body: JSON.stringify(payload) })
  loadView()
}

async function createProduct() {
  await api('/api/admin/products', {
    method: 'POST',
    body: JSON.stringify({
      name: $('productName').value,
      type: $('productType').value,
      platform: $('productPlatform').value,
      mode: '烽火地带',
      price: Number($('productPrice').value || 0),
      status: '下架',
      allowWorkerSelection: true
    })
  })
  loadView()
}

async function createAdminUser() {
  await api('/api/admin/admin-users', {
    method: 'POST',
    body: JSON.stringify({
      username: $('adminUsername').value,
      role: $('adminRole').value,
      password: $('adminPassword').value
    })
  })
  loadView()
}

async function saveAdminUser(userId) {
  const role = document.querySelector(`[data-admin-role="${userId}"]`).value
  const enabled = document.querySelector(`[data-admin-enabled="${userId}"]`).value === 'true'
  await api(`/api/admin/admin-users/${userId}`, {
    method: 'PUT',
    body: JSON.stringify({ role, enabled })
  })
  loadView()
}

async function resetAdminPassword(userId) {
  const input = document.querySelector(`[data-admin-password="${userId}"]`)
  await api(`/api/admin/admin-users/${userId}`, {
    method: 'PUT',
    body: JSON.stringify({ password: input.value })
  })
  input.value = ''
  loadView()
}

async function login() {
  try {
    const data = await api('/api/admin/login', {
      method: 'POST',
      body: JSON.stringify({ username: $('username').value, password: $('password').value })
    })
    state.token = data.token
    state.user = data.user
    state.permissions = data.user.permissions || []
    localStorage.setItem('delta_admin_token', state.token)
    $('loginPanel').classList.add('hidden')
    $('shell').classList.remove('hidden')
    applyPermissions()
    setView(state.view)
  } catch (error) {
    alert(error.message)
  }
}

function logout() {
  state.token = ''
  state.user = null
  state.permissions = []
  localStorage.removeItem('delta_admin_token')
  $('shell').classList.add('hidden')
  $('loginPanel').classList.remove('hidden')
}

function openPasswordModal() {
  $('currentPassword').value = ''
  $('newPassword').value = ''
  $('confirmPassword').value = ''
  $('passwordModal').classList.remove('hidden')
}

function closePasswordModal() {
  $('passwordModal').classList.add('hidden')
}

async function changePassword() {
  const currentPassword = $('currentPassword').value
  const newPassword = $('newPassword').value
  const confirmPassword = $('confirmPassword').value
  if (newPassword !== confirmPassword) {
    alert('两次新密码不一致')
    return
  }
  try {
    await api('/api/admin/password', {
      method: 'POST',
      body: JSON.stringify({ currentPassword, newPassword })
    })
    alert('密码已更新，请重新登录')
    closePasswordModal()
    logout()
  } catch (error) {
    alert(error.message)
  }
}

$('loginPanel').onsubmit = event => {
  event.preventDefault()
  login()
}
$('refreshBtn').onclick = loadView
$('logoutBtn').onclick = logout
$('passwordBtn').onclick = openPasswordModal
$('cancelPassword').onclick = closePasswordModal
$('closeOrder').onclick = closeOrderDetail
$('passwordForm').onsubmit = event => {
  event.preventDefault()
  changePassword()
}
document.querySelectorAll('.nav').forEach(button => {
  button.onclick = () => setView(button.dataset.view)
})

if (state.token) {
  api('/api/admin/me')
    .then(user => {
      state.user = user
      state.permissions = user.permissions || []
      $('loginPanel').classList.add('hidden')
      $('shell').classList.remove('hidden')
      applyPermissions()
      setView(state.view)
    })
    .catch(() => logout())
}
