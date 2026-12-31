const U = require('../../../utils/ui2026')
// 时光页：横轴竖轴结构不动；标题后小阶段图标；阶段真过滤；日卡捏合收缩；
// 日历图例筛选、点日期只选中、顶部待办/疫苗入口、观察期预标注。
Page({
  data: {
    stages: U.STAGES, stage: 'infant', stageIcon: '🍼', axisOpen: false,
    view: 'axis', days: [], collapsed: {}, allCollapsed: false, shownDays: 14,
    calYear: 2026, calMonth: 12, cells: [], legend: [
      { k: 'vaccine', name: '疫苗', color: '#A44230' }, { k: 'record', name: '有记录', color: '#D9A679' },
      { k: 'photo', name: '有照片', color: '#4E7A5A' }, { k: 'todo', name: '待办', color: '#7A6BC4' },
      { k: 'watch', name: '打完观察期', color: '#E07B39' }
    ],
    filter: '', selected: '', monthTodos: [], monthVaccines: [], monthStream: [],
    sheet: '', todoText: '', todoDate: '', todoTime: '09:00', editVacId: '', danger: U.VAC_DANGER
  },
  onShow() {
    if (!U.state.profile.done) { wx.redirectTo({ url: '/pages/ui/onboarding/onboarding' }); return }
    this.refresh()
  },
  refresh() {
    const birth = U.state.profile.birth, stage = this.data.stage
    const dates = [...new Set(U.state.records.map(r => r.date).concat(U.state.photos.map(p => p.date)))]
      .filter(d => U.stageOfDate(d, birth) === stage || (stage === 'preparing' && d < '2026-01-01'))
      .sort().reverse()
    const days = dates.slice(0, this.data.shownDays).map(date => ({
      date, age: U.ageText(date, birth),
      count: U.recordsOn(date).length + U.state.photos.filter(p => p.date === date).length,
      records: U.recordsOn(date), photos: U.state.photos.filter(p => p.date === date)
    }))
    this.setData({
      days, hasMore: dates.length > this.data.shownDays,
      stageIcon: U.STAGES.find(s => s.key === stage).icon
    })
    this.buildCal()
  },
  // 横轴：点标题后小图标展开，选中飞回（CSS 过渡）并收起
  toggleAxis() { this.setData({ axisOpen: !this.data.axisOpen }) },
  pickStage(e) {
    const stage = e.currentTarget.dataset.k
    // 切阶段日历跳到该阶段月份
    const monthOf = { preparing: [2025, 11], pregnancy: [2026, 3], birth: [2026, 10], infant: [2026, 12], toddler: [2027, 12], preschool: [2030, 1] }[stage]
    this.setData({ stage, axisOpen: false, shownDays: 14, calYear: monthOf[0], calMonth: monthOf[1], selected: '' }, () => this.refresh())
  },
  toggleView() { this.setData({ view: this.data.view === 'axis' ? 'cal' : 'axis' }) },
  toggleDay(e) {
    const d = e.currentTarget.dataset.d, c = { ...this.data.collapsed }
    c[d] = !c[d]; this.setData({ collapsed: c })
  },
  // 双指捏合：收拢全收、张开展开，松手吸附（跟手压缩由 scale 过渡近似，真机手感待验）
  onTouchStart(e) { if (e.touches.length === 2) this._pinch = this._dist(e) },
  onTouchMove(e) {
    if (e.touches.length !== 2 || !this._pinch) return
    const ratio = this._dist(e) / this._pinch
    if (ratio < 0.75 && !this.data.allCollapsed) this.setAll(true)
    if (ratio > 1.3 && this.data.allCollapsed) this.setAll(false)
  },
  onTouchEnd() { this._pinch = 0 },
  _dist(e) { const [a, b] = e.touches; return Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY) },
  setAll(v) {
    const c = {}; this.data.days.forEach(d => c[d.date] = v)
    this.setData({ collapsed: c, allCollapsed: v })
    if (v) wx.showToast({ title: '双指张开可展开', icon: 'none' })
  },
  loadMore() { this.setData({ shownDays: this.data.shownDays + 14 }, () => this.refresh()) }, // 照片/日卡14天一批
  // ---- 日历 ----
  buildCal() {
    const { calYear: y, calMonth: m, filter, selected } = this.data
    const first = new Date(y, m - 1, 1), start = (first.getDay() + 6) % 7
    const total = new Date(y, m, 0).getDate(), cells = []
    for (let i = 0; i < start; i++) cells.push({ blank: true })
    for (let d = 1; d <= total; d++) {
      const date = y + '-' + U.pad(m) + '-' + U.pad(d), marks = U.dayMarks(date)
      cells.push({ date, d, marks, dim: filter && !marks[filter], on: selected === date, today: date === '2026-12-29' })
    }
    const inMonth = s => s.startsWith(y + '-' + U.pad(m))
    const inSel = s => !selected || s === selected
    const show = k => !filter || filter === k
    this.setData({
      cells,
      monthTodos: show('todo') ? U.state.todos.filter(t => inMonth(t.date) && inSel(t.date)) : [],
      monthVaccines: show('vaccine') || show('watch')
        ? U.state.vaccines.filter(v => inMonth(v.date) && inSel(v.date))
          .map(v => ({ ...v, watch: U.watchOf(v.name) })) : [],
      monthStream: (show('record') || show('photo'))
        ? U.state.photos.filter(p => inMonth(p.date) && inSel(p.date)).map(p => ({ ...p, kind: '照片' }))
          .concat(U.state.records.filter(r => inMonth(r.date) && inSel(r.date)).map(r => ({ ...r, kind: r.type })))
          .filter(x => filter === 'photo' ? x.kind === '照片' : filter === 'record' ? x.kind !== '照片' : true)
          .sort((a, b) => (b.date + (b.time || '99')).localeCompare(a.date + (a.time || '99'))) : []
    })
  },
  moveMonth(e) {
    let { calYear: y, calMonth: m } = this.data
    m += Number(e.currentTarget.dataset.n); if (m < 1) { m = 12; y-- } if (m > 12) { m = 1; y++ }
    this.setData({ calYear: y, calMonth: m, selected: '' }, () => this.buildCal())
  },
  tapLegend(e) {
    const k = e.currentTarget.dataset.k
    this.setData({ filter: this.data.filter === k ? '' : k }, () => this.buildCal()) // 再点恢复全部
  },
  tapDate(e) { // 只选中高亮、只看那天，不弹大弹窗；再点取消
    const d = e.currentTarget.dataset.d
    this.setData({ selected: this.data.selected === d ? '' : d }, () => this.buildCal())
  },
  clearSel() { this.setData({ selected: '' }, () => this.buildCal()) },
  // ---- 顶部入口 ----
  openSheet(e) {
    const sheet = e.currentTarget.dataset.s
    this.setData({ sheet, todoDate: this.data.selected || '2026-12-29' })
  },
  closeSheet() { this.setData({ sheet: '' }) },
  onInput(e) { this.setData({ [e.currentTarget.dataset.f]: e.detail.value }) },
  addTodo() {
    if (!this.data.todoText.trim()) { wx.showToast({ title: '写一下待办什么', icon: 'none' }); return }
    U.state.todos.push({ id: 't' + Date.now(), date: this.data.todoDate, time: this.data.todoTime, text: this.data.todoText.trim(), done: false })
    this.setData({ sheet: '', todoText: '' }, () => this.buildCal())
  },
  pickVac(e) { this.setData({ editVacId: e.currentTarget.dataset.id }) },
  onVacDate(e) {
    const v = U.state.vaccines.find(x => x.id === this.data.editVacId)
    if (v) v.date = e.detail.value // 待打/已打都可改期；正式版须走业务层校验
    this.setData({ sheet: '' }, () => this.buildCal())
  },
  addPhoto() { wx.showToast({ title: '选照片（待接业务）', icon: 'none' }) },
  addGrowth() { wx.showToast({ title: '成长（待接业务）', icon: 'none' }) }
})
