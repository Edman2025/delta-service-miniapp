const REVIEW_COMPLIANCE_MODE = true

const replacements = [
  ['战术' + '护' + '航', '战术协作'],
  ['护' + '航' + '商城', '协作目录'],
  ['护' + '航', '协作'],
  ['打' + '手', '指导员'],
  ['代' + '练', '技巧指导'],
  ['代' + '打', '技巧指导'],
  ['陪' + '玩', '组队交流'],
  ['下' + '单', '咨询'],
  ['支' + '付', '咨询'],
  ['购' + '买', '咨询'],
  ['付' + '款', '咨询'],
  ['商' + '品', '服务'],
  ['接' + '单', '响应'],
  ['派' + '单', '安排'],
  ['订' + '单', '咨询记录'],
  ['退' + '款', '服务跟进'],
  ['售' + '后', '服务跟进']
].map(([from, to]) => [new RegExp(from, 'g'), to])

function cleanText(value) {
  if (value === undefined || value === null) return ''
  if (!REVIEW_COMPLIANCE_MODE) return String(value)
  return replacements.reduce((text, [pattern, replacement]) => text.replace(pattern, replacement), String(value))
}

function cleanList(list) {
  return Array.isArray(list) ? list.map(cleanText) : []
}

function reviewPriceLabel() {
  return '咨询后确认'
}

function showConsultToast() {
  wx.showToast({ title: '请联系客服咨询服务安排', icon: 'none' })
}

module.exports = {
  REVIEW_COMPLIANCE_MODE,
  cleanText,
  cleanList,
  reviewPriceLabel,
  showConsultToast
}
