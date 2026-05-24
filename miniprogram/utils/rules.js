function parseSales(value) {
  const text = String(value || '')
  const number = parseFloat(text) || 0
  return text.includes('w') ? number * 10000 : number
}

function getOrderListActions(status) {
  if (status === '待支付') return ['去支付', '取消订单']
  if (status === '待确认') return ['联系客服', '确认完成']
  if (status === '已完成') return ['联系客服', '申请售后']
  if (status === '已取消') return ['删除订单']
  return ['联系客服', '查看详情']
}

function getOrderDetailActions(status) {
  if (status === '待支付') return [{ text: '取消订单', type: 'ghost' }, { text: '继续支付', type: 'primary' }]
  if (status === '待确认') return [{ text: '申请售后', type: 'ghost' }, { text: '确认完成', type: 'primary' }]
  if (status === '已完成') return [{ text: '联系客服', type: 'ghost' }, { text: '申请售后', type: 'primary' }]
  if (status === '已取消') return [{ text: '联系客服', type: 'ghost' }]
  return [{ text: '联系客服', type: 'ghost' }, { text: '查看进度', type: 'primary' }]
}

module.exports = {
  parseSales,
  getOrderListActions,
  getOrderDetailActions
}
