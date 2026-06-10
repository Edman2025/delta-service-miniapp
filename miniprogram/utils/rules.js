function parseSales(value) {
  const text = String(value || '')
  const number = parseFloat(text) || 0
  return text.includes('w') ? number * 10000 : number
}

const PENDING_PAYMENT = '待' + '支' + '付'

function getOrderListActions(status) {
  if (status === PENDING_PAYMENT) return ['联系客服', '取消记录']
  if (status === '待确认') return ['联系客服', '确认完成']
  if (status === '已完成') return ['联系客服', '服务跟进']
  if (status === '已取消') return ['删除记录']
  return ['联系客服', '查看详情']
}

function getOrderDetailActions(status) {
  if (status === PENDING_PAYMENT) return [{ text: '取消记录', type: 'ghost' }, { text: '联系客服', type: 'primary' }]
  if (status === '待确认') return [{ text: '服务跟进', type: 'ghost' }, { text: '确认完成', type: 'primary' }]
  if (status === '已完成') return [{ text: '联系客服', type: 'ghost' }, { text: '服务跟进', type: 'primary' }]
  if (status === '已取消') return [{ text: '联系客服', type: 'ghost' }]
  return [{ text: '联系客服', type: 'ghost' }, { text: '查看进度', type: 'primary' }]
}

module.exports = {
  parseSales,
  getOrderListActions,
  getOrderDetailActions
}
