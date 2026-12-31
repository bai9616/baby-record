const U = require('../../../utils/ui2026')
// 记录页：快速登记、汇总可点进详情、趋势尿布分小便大便、夜间模式、
// 补录只顶部统一入口、按上次记、撤销、今日待办默认收起。
Page({
  data: {
    today: '2026-12-29', night: false, sum: {}, todoOpen: false, todos: [],
    feeding: '奶粉', feedTypes: [], showPump: false, last: {},
    sheet: '', detailTab: 'feed', range: 'day', trend: [], detailRows: [],
    backfillSub: '', toast: '', undoId: ''
  },
  onShow() {
    if (!U.state.profile.done) { wx.redirectTo({ url: '/pages/ui/onboarding/onboarding' }); return }
    this.refresh()
  },
  refresh() {
    const mode = U.state.profile.feeding
    this.setData({
      sum: U.summary(this.data.today), todos: U.dueTodos(this.data.today),
      feeding: mode, feedTypes: U.feedTypes(mode), showPump: U.showPumping(mode),
      last: U.state.lastFeed, night: U.state.night
    })
  },
  toggleNight() { U.state.night = !U.state.night; this.setData({ night: U.state.night }) }, // 月亮/太阳互换
  toggleTodo() { this.setData({ todoOpen: !this.data.todoOpen }) },
  doneTodo(e) {
    const t = U.state.todos.find(x => x.id === e.currentTarget.dataset.id)
    if (t) t.done = true
    this.refresh()
  },
  // 快捷登记：按上次记，一次点击；记错可撤销
  quickFeed() { this.addRecord({ type: 'feed', sub: U.state.lastFeed.sub, amount: U.state.lastFeed.amount }) },
  quickDiaper(e) { this.addRecord({ type: 'diaper', sub: e.currentTarget.dataset.v }) },
  addRecord(r) {
    const rec = { id: 'r' + Date.now(), date: this.data.today, time: '现在', minutes: 0, amount: 0, ...r }
    U.state.records.push(rec)
    if (r.type === 'feed' && r.sub !== '喝水') U.state.lastFeed = { sub: r.sub, amount: r.amount }
    this.setData({ toast: '记好了', undoId: rec.id })
    this.refresh()
    clearTimeout(this._tt); this._tt = setTimeout(() => this.setData({ toast: '' }), 4000)
  },
  undo() {
    U.state.records = U.state.records.filter(r => r.id !== this.data.undoId)
    this.setData({ toast: '' }); this.refresh()
  },
  openSheet(e) { this.setData({ sheet: e.currentTarget.dataset.s }) },
  closeSheet() { this.setData({ sheet: '' }) },
  pickBackfill(e) { this.setData({ backfillSub: e.currentTarget.dataset.v }) },
  saveBackfill() {
    if (!this.data.backfillSub) return
    this.addRecord({ type: 'feed', sub: this.data.backfillSub, amount: U.state.lastFeed.amount })
    this.setData({ sheet: '' })
  },
  breastTimer() { this.setData({ sheet: 'breast' }) },
  // 亲喂防记错：已喂5/10分钟回填；过长截断阈值待 PF 核（交接待核项），暂按60分钟提示
  breastDone(e) {
    const back = Number(e.currentTarget.dataset.back || 0)
    this.addRecord({ type: 'feed', sub: '亲喂', amount: 0, minutes: back })
    this.setData({ sheet: '' })
    wx.showToast({ title: '下次换另一边喂', icon: 'none' })
  },
  // 汇总三项可点进详情
  openDetail(e) {
    this.setData({ sheet: 'detail', detailTab: e.currentTarget.dataset.t, range: 'day' }, () => this.buildDetail())
  },
  setRange(e) { this.setData({ range: e.currentTarget.dataset.r }, () => this.buildDetail()) },
  buildDetail() {
    const { range, detailTab, today } = this.data
    const n = range === 'day' ? 1 : range === 'week' ? 7 : 30 // 自定义暂同近30天，日期选择待接业务
    const dates = Array.from({ length: n }, (_, i) => U.addDays(today, i - n + 1))
    const type = detailTab === 'feed' ? 'feed' : detailTab
    this.setData({
      trend: U.trend(dates),
      detailRows: U.state.records.filter(r => dates.includes(r.date) && r.type === type)
        .sort((a, b) => (b.date + b.time).localeCompare(a.date + a.time))
    })
  },
  exportAI() {
    const text = this.data.detailRows.map(r => r.date + ' ' + r.time + ' ' + r.sub + (r.amount ? ' ' + r.amount + 'ml' : '')).join('\n')
    wx.setClipboardData({ data: text, success: () => wx.showToast({ title: '复制好了', icon: 'none' }) })
  }
})
