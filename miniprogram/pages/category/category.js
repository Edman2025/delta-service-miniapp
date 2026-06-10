const { fetchWorkers, getFilterConfig, fetchFilterConfig } = require('../../utils/api')
const { applySafeArea } = require('../../utils/safe')
const { enableShareMenu, buildShare, buildTimelineShare } = require('../../utils/share')
const {
  platforms,
  workerStatuses,
  workerMaps,
  workerDifficulties,
  workerSortOptions
} = getFilterConfig()

const defaultWorkerSort = '推荐'

function includesValue(list, value) {
  return Array.isArray(list) && list.includes(value)
}

Page({
  data: {
    safeStyle: '',
    workers: [],
    filtered: [],
    statuses: workerStatuses,
    platforms,
    maps: workerMaps,
    difficulties: workerDifficulties,
    sortOptions: workerSortOptions,
    activeStatus: '全部',
    activePlatform: '全部',
    activeMap: '全部',
    activeDifficulty: '全部',
    activeSort: defaultWorkerSort,
    keyword: ''
  },
  onLoad() {
    applySafeArea(this)
    enableShareMenu()
    this.loadFiltersAndWorkers()
  },
  loadFiltersAndWorkers() {
    fetchFilterConfig()
      .then(config => {
        this.setData({
          statuses: config.workerStatuses || workerStatuses,
          platforms: config.platforms || platforms,
          maps: config.workerMaps || workerMaps,
          difficulties: config.workerDifficulties || workerDifficulties,
          sortOptions: config.workerSortOptions || workerSortOptions
        })
      })
      .catch(() => {})
      .finally(() => this.loadRemoteWorkers())
  },
  loadRemoteWorkers() {
    const params = {
      status: this.data.activeStatus,
      platform: this.data.activePlatform,
      map: this.data.activeMap,
      difficulty: this.data.activeDifficulty,
      sort: this.data.activeSort,
      keyword: this.data.keyword
    }
    fetchWorkers(params)
      .then(remoteWorkers => {
        this.setData({ workers: remoteWorkers }, this.filter)
      })
      .catch(() => {
        this.setData({ workers: [], filtered: [] })
        wx.showToast({ title: '护航数据加载失败，请稍后再试', icon: 'none' })
      })
  },
  onShow() {
    const hint = wx.getStorageSync('categoryHint')
    if (hint) {
      wx.removeStorageSync('categoryHint')
      const platform = hint.includes('手游') ? '手游' : hint.includes('端游') ? '端游' : '全部'
      this.setData({ activePlatform: platform, activeStatus: '可接单' }, this.filter)
    }
  },
  updateKeyword(e) {
    this.setData({ keyword: e.detail.value }, this.filter)
  },
  setStatus(e) {
    this.setData({ activeStatus: e.currentTarget.dataset.value }, () => this.loadRemoteWorkers())
  },
  setPlatform(e) {
    this.setData({ activePlatform: e.currentTarget.dataset.value }, () => this.loadRemoteWorkers())
  },
  setMap(e) {
    this.setData({ activeMap: e.currentTarget.dataset.value }, () => this.loadRemoteWorkers())
  },
  setDifficulty(e) {
    this.setData({ activeDifficulty: e.currentTarget.dataset.value }, () => this.loadRemoteWorkers())
  },
  setSort(e) {
    this.setData({ activeSort: e.currentTarget.dataset.value }, () => this.loadRemoteWorkers())
  },
  filter() {
    const {
      activeStatus,
      activePlatform,
      activeMap,
      activeDifficulty,
      activeSort,
      keyword
    } = this.data
    const searchText = keyword.trim().toLowerCase()
    const filtered = this.data.workers.filter(item => {
      const haystack = `${item.codeName}${item.level}${item.status}${item.maps.join('')}${item.tags.join('')}${item.intro}${item.role}`.toLowerCase()
      const matchStatus = activeStatus === '全部' || item.status === activeStatus
      const matchPlatform = activePlatform === '全部' || includesValue(item.platforms, activePlatform)
      const matchMap = activeMap === '全部' || includesValue(item.maps, activeMap) || includesValue(item.maps, '全地图')
      const matchDifficulty = activeDifficulty === '全部' || includesValue(item.difficulties, activeDifficulty)
      const matchKeyword = !searchText || haystack.includes(searchText)
      return matchStatus && matchPlatform && matchMap && matchDifficulty && matchKeyword
    })
    const sorted = filtered.slice().sort((a, b) => {
      if (activeSort === '在线优先') return Number(b.status === '可接单') - Number(a.status === '可接单')
      if (activeSort === '评分最高') return Number(b.rating) - Number(a.rating)
      if (activeSort === '服务最多') return b.servedCount - a.servedCount
      if (activeSort === '价格升序') return a.hourPrice - b.hourPrice
      if (activeSort === '价格降序') return b.hourPrice - a.hourPrice
      return Number(b.canBeSelected) - Number(a.canBeSelected)
    })
    this.setData({ filtered: sorted })
  },
  goWorker(e) {
    wx.navigateTo({ url: `/pages/worker-detail/worker-detail?id=${e.currentTarget.dataset.id}` })
  },
  orderWorker(e) {
    const id = e.currentTarget.dataset.id
    const worker = this.data.workers.find(item => item.id === id)
    if (!worker) return
    if (worker.canOrder) {
      wx.navigateTo({ url: `/pages/checkout/checkout?workerId=${id}` })
      return
    }
    if (worker.canReserve) {
      wx.navigateTo({ url: `/pages/checkout/checkout?workerId=${id}&reserve=1` })
      return
    }
    if (!worker || worker.status !== '可接单' || !worker.canBeSelected) {
      wx.showToast({ title: '当前仅支持预约或咨询', icon: 'none' })
      return
    }
  },
  reset() {
    this.setData({
      activeStatus: '全部',
      activePlatform: '全部',
      activeMap: '全部',
      activeDifficulty: '全部',
      activeSort: '推荐',
      keyword: ''
    }, () => this.loadRemoteWorkers())
  },
  onShareAppMessage() {
    return buildShare({
      title: '战术护航在线打手列表｜可指定下单',
      path: '/pages/category/category'
    })
  },
  onShareTimeline() {
    return buildTimelineShare({
      title: '战术护航在线打手列表',
      query: ''
    })
  }
})
