// 连续任务 64–99（第7–10批）回归：日历待办/设置反馈/工程回归/docs原型，全部虚构数据
const assert = require('node:assert/strict')
const fs = require('node:fs'), path = require('node:path'), os = require('node:os')
const { spawnSync } = require('node:child_process')
const F = require('./factory.cjs')
const copy = F.copy
let store, extra = {}, toasts = [], modals = [], navs = [], relaunches = 0
let clipboard = null, clipboardFail = false, subscribeCalls = 0, infoFail = false, removeFail = false, reLaunchFail = false
global.wx = {
  getStorageSync: k => copy(k === 'baby-record-v1' ? store : extra[k]),
  setStorageSync: (k, x) => { if (k === 'baby-record-v1') store = copy(x); else extra[k] = copy(x) },
  removeStorageSync(k) { if (removeFail) throw new Error('remove fail'); delete extra[k] },
  clearStorageSync() { store = undefined; extra = {} },
  getStorageInfoSync: () => { if (infoFail) throw new Error('info fail'); return { keys: ['baby-record-v1', ...Object.keys(extra)] } },
  getFileSystemManager: () => ({ mkdirSync() {}, unlink(o) { o.success && o.success() }, access(o) { o.success && o.success() } }),
  env: { USER_DATA_PATH: '/test' },
  showToast: o => toasts.push(o.title),
  showModal: o => { modals.push(o); o.success && o.success({ confirm: true }) },
  setClipboardData: o => { if (clipboardFail) { o.fail && o.fail({ errMsg: 'setClipboardData:fail' }) } else { clipboard = o.data; o.success && o.success() } },
  requestSubscribeMessage: o => { subscribeCalls++; o.fail && o.fail({}) },
  navigateTo: o => navs.push(o.url), navigateBack() {}, switchTab: o => navs.push(o.url),
  reLaunch(o) { relaunches++; if (reLaunchFail && o && o.fail) o.fail({ errMsg: 'reLaunch:fail' }) }, hideShareMenu() {}, hideTabBar() {}, showTabBar() {},
  pageScrollTo() {}, previewImage() {}, setNavigationBarTitle() {}, showLoading() {}, hideLoading() {}
}
global.getApp = () => ({})
let page
global.Page = p => {
  page = p; p.data = copy(p.data)
  p.setData = function (o) {
    for (const [k, v] of Object.entries(o)) {
      const m = k.match(/^(\w+)\[(\d+)\]\.(\w+)$/)
      if (m) this.data[m[1]][+m[2]][m[3]] = v; else this.data[k] = v
    }
  }
}
const S = require('../miniprogram/utils/store')
const M = require('../miniprogram/utils/remind')
const V = require('../miniprogram/utils/vaccinePlan')
const R = require('../miniprogram/utils/route')
const ts = (d, t) => new Date(d + 'T' + t + ':00').getTime()
function freshPage(p) { delete require.cache[require.resolve(p)]; require(p); return page }
const ok = n => console.log(n + ' ok')

async function main() {
  // ---------- 第7批 64–72 日历与待办 ----------
  // 64 方案切换再切回，已完成记录不丢
  store = F.emptyDb()
  store.vaccines = { hepb1: { date: '2026-10-12', place: '虚构门诊', note: '' } }
  store.vaccinePlan = { ids: ['hepb1', 'bcg', 'hepb2'], dates: {} }
  let vp = freshPage('../miniprogram/pages/vaccine/vaccine.js')
  vp.choose()
  vp.data.options = vp.data.options.map(o => ({ ...o, checked: o.id === 'opt_hib' || o.locked }))
  vp.savePlan() // 切到自选方案
  assert.deepEqual(store.vaccines.hepb1.date, '2026-10-12', '64 切方案不丢已打记录')
  assert.ok(V.rows(store).some(r => r.id === 'hepb1' && r.done), '64 已打行仍展示')
  vp.choose()
  vp.data.options = vp.data.options.map(o => ({ ...o, checked: ['hepb1', 'bcg', 'hepb2'].includes(o.id) }))
  vp.savePlan() // 切回
  assert.deepEqual(store.vaccinePlan.ids, ['hepb1', 'bcg', 'hepb2'])
  assert.equal(store.vaccines.hepb1.place, '虚构门诊', '64 切回后已完成详情不丢')
  ok(64)
  // 65 自定义事项同名不同标识分别维护
  store = F.emptyDb()
  store.reminders = [{ id: 'a', title: '吃AD', time: '09:00' }, { id: 'b', title: '吃AD', time: '09:00' }]
  store.customVaccines = [{ id: 'c1', name: '虚构苗', plan: '2026-12-20', date: '' }, { id: 'c2', name: '虚构苗', plan: '2026-12-21', date: '' }]
  let tp = freshPage('../miniprogram/pages/timeline/timeline.js')
  tp.toggleTodo({ currentTarget: { dataset: { key: 'custom-a' } } })
  let todos = M.todayTodos(store, S.todayStr())
  assert.equal(todos.find(t => t.key === 'custom-a').done, true)
  assert.equal(todos.find(t => t.key === 'custom-b').done, false, '65 勾一项不联动同名另一项')
  tp.offTodo({ currentTarget: { dataset: { key: 'custom-a', id: 'a' } } })
  assert.deepEqual(store.reminders.map(r => r.id), ['b'], '65 删除只删目标标识')
  assert.equal(V.events(store).filter(e => e.name === '虚构苗').length, 2, '65 同名自定义疫苗并存')
  ok(65)
  // 66 跨月改期：旧日历移除、新日期出现一次、时光页同步
  store = F.emptyDb()
  store.vaccinePlan = { ids: ['hepb2'], dates: { hepb2: '2026-11-12' } }
  store.customVaccines = [{ id: 'c1', name: '虚构苗', plan: '2026-11-20', date: '' }]
  vp = freshPage('../miniprogram/pages/vaccine/vaccine.js')
  vp.setData({ editing: { kind: 'custom', id: 'c1', name: '虚构苗', plan: '2026-12-05', date: '', note: '' } })
  vp.saveEdit()
  assert.equal(store.customVaccines[0].plan, '2026-12-05')
  const ev66 = V.events(store).filter(e => e.id === 'c1')
  assert.equal(ev66.length, 1); assert.equal(ev66[0].date, '2026-12-05', '66 新日期出现一次')
  const g66 = R.group(store, false)
  assert.ok(!(g66['2026-11-20'] || {}).plans?.includes('虚构苗'), '66 旧日时光页移除')
  assert.deepEqual(g66['2026-12-05'].plans, ['虚构苗'], '66 时光页同步新日')
  const cellsNov = R.calendar('2026-11', g66), cellsDec = R.calendar('2026-12', g66)
  assert.equal(cellsNov.find(c => c.date === '2026-11-20').plan, false, '66 旧月历无标记')
  assert.equal(cellsDec.find(c => c.date === '2026-12-05').plan, true, '66 新月历有标记')
  ok(66)
  // 67 已完成事项不再显示为未完成，重启一致
  store = F.emptyDb()
  store.vaccines = { hepb2: { date: '2026-11-12' } }
  store.vaccinePlan = { ids: ['hepb2'], dates: {} }
  store.checkupsDone = { c1: { date: '2026-11-12' } }
  store.reminders = [{ id: 'a', title: '吃AD', time: '09:00' }]
  store.reminderDone = { [S.todayStr() + '|custom-a']: true }
  const db67 = S.load() // 模拟重启重读
  todos = M.todayTodos(db67, S.todayStr())
  assert.ok(!todos.some(t => t.vaccine), '67 已打疫苗不进待办')
  assert.equal(todos.find(t => t.key === 'custom-a').done, true, '67 勾选重启一致')
  assert.ok(!M.suggestions(db67, S.todayStr()).some(t => t.key === 'checkup-c1'), '67 已做儿保不重复提醒')
  ok(67)
  // 68 提醒边界 ±7 含端点、±8 不含（固定时钟口径 today=2026-12-19）
  const db68 = F.emptyDb(); db68.vaccinePlan = { ids: [], dates: {} }
  db68.customVaccines = [-8, -7, 0, 7, 8].map(n => ({ id: 'v' + n, name: '虚构苗' + n, plan: R.addDays('2026-12-19', n), date: '' }))
  const dates68 = M.todayTodos(db68, '2026-12-19').filter(t => t.vaccine).map(t => t.date).sort()
  assert.deepEqual(dates68, ['2026-12-11', '2026-12-12', '2026-12-19', '2026-12-26'], '68 逾期保留，未来七天含端点')
  ok(68)
  // 69 单次忽略只忽略目标，下一次同类不受影响
  store = F.emptyDb(); store.vaccinePlan = { ids: [], dates: {} }
  store.customVaccines = [{ id: 'c1', name: '虚构苗', plan: S.todayStr(), date: '' },
    { id: 'c2', name: '虚构苗二', plan: S.todayStr(), date: '' }]
  tp = freshPage('../miniprogram/pages/timeline/timeline.js'); tp.onShow()
  const vac69 = tp.data.todos.filter(t => t.vaccine)
  assert.equal(vac69.length, 2)
  tp.offTodo({ currentTarget: { dataset: { key: vac69[0].key, id: '' } } })
  todos = M.todayTodos(store, S.todayStr()).filter(t => t.vaccine)
  assert.equal(todos.length, 1, '69 只忽略目标')
  const next69 = F.copy(store); next69.customVaccines[0].plan = R.addDays(S.todayStr(), 30)
  assert.ok(M.todayTodos(next69, R.addDays(S.todayStr(), 30)).some(t => t.key.includes('c1')), '69 下一次同类不受影响')
  ok(69)
  // 70 月历首尾：闰年二月、周一/周日开始的月份无漏日重日
  for (const [ym, days] of [['2024-02', 29], ['2026-02', 28], ['2026-06', 30], ['2026-11', 30], ['2026-12', 31]]) {
    const cells = R.calendar(ym, {}).filter(c => c.date)
    assert.equal(cells.length, days, '70 ' + ym + ' 天数')
    assert.equal(new Set(cells.map(c => c.date)).size, days, '70 ' + ym + ' 无重日')
    assert.equal(cells[0].date, ym + '-01'); assert.equal(cells[days - 1].date, ym + '-' + days)
    const lead = R.calendar(ym, {}).findIndex(c => c.date)
    assert.equal(lead, (new Date(ym + '-01T00:00:00').getDay() + 6) % 7, '70 ' + ym + ' 周一起始对齐')
  }
  ok(70)
  // 71 跨午夜：昨日勾选不串今日，前后台跨日刷新
  const db71 = F.emptyDb(); db71.reminders = [{ id: 'a', title: '吃AD', time: '09:00' }]
  db71.reminderDone = { '2026-12-19|custom-a': true }
  assert.equal(M.todayTodos(db71, '2026-12-19').find(t => t.custom).done, true)
  assert.equal(M.todayTodos(db71, '2026-12-20').find(t => t.custom).done, false, '71 昨日勾选不串今日')
  store = F.copy(db71); store.reminderDone = { [R.addDays(S.todayStr(), -1) + '|custom-a']: true }
  tp = freshPage('../miniprogram/pages/timeline/timeline.js'); tp.onHide(); tp.onShow()
  assert.equal(tp.data.todos.find(t => t.custom).done, false, '71 回前台按今天刷新')
  ok(71)
  // 72 自定义提醒重启核对，不调用微信订阅/发送
  store = F.emptyDb(); subscribeCalls = 0
  tp = freshPage('../miniprogram/pages/timeline/timeline.js')
  tp.addReminder(); tp.setData({ newTitle: '虚构提醒', newTime: '08:30' }); tp.saveReminder()
  const db72 = S.load()
  assert.deepEqual(db72.reminders.map(r => [r.title, r.time]), [['虚构提醒', '08:30']], '72 重启名称/时间一致（每日出现，无频次字段）')
  assert.equal(await M.requestSubscribe(), false, '72 未发布不弹订阅')
  assert.equal(subscribeCalls, 0, '72 不调用微信订阅接口')
  assert.ok(!/requestSubscribeMessage|sendMessage/.test(fs.readFileSync('miniprogram/pages/timeline/timeline.js', 'utf8')), '72 页面无发送接口')
  ok(72)

  // ---------- 第8批 73–81 设置与反馈 ----------
  // 73 反馈来源标明页面
  store = F.emptyDb(); clipboard = null
  let jp = freshPage('../miniprogram/pages/journey/journey.js')
  jp.openFeedback(); jp.fbInput({ detail: { value: '虚构反馈' } }); jp.copyFeedback()
  assert.match(clipboard, /页面：时光页/, '73 时光页来源')
  tp = freshPage('../miniprogram/pages/timeline/timeline.js')
  tp.openFeedback(); tp.setData({ feedbackText: '虚构反馈' }); tp.copyFeedback()
  assert.match(clipboard, /页面：记录页/, '73 记录页来源')
  ok(73)
  // 74 版本标识取实际版本、无 undefined
  const fb74 = M.feedbackText('时光页', '虚构', new Date('2026-12-19T10:00:00'))
  assert.match(fb74, new RegExp('版本 ' + S.VERSION.replace(/\./g, '\\.')))
  assert.ok(!/undefined|NaN/.test(fb74), '74 无 undefined')
  assert.match(fb74, /2026-12-19 10:00/)
  ok(74)
  // 75 反馈空输入不产生复制/异常
  clipboard = null; toasts = []
  tp.openFeedback(); tp.setData({ feedbackText: '  \n\t ' }); tp.copyFeedback()
  assert.equal(clipboard, null, '75 空格换行不复制')
  assert.ok(toasts.length >= 1)
  jp.openFeedback(); jp.fbInput({ detail: { value: '   ' } }); jp.copyFeedback()
  assert.equal(clipboard, null, '75 时光页空输入不复制')
  ok(75)
  // 76 剪贴板失败不误报成功、文本可再次复制
  clipboardFail = true; toasts = []; clipboard = null
  tp.openFeedback(); tp.setData({ feedbackText: '虚构反馈76' }); tp.copyFeedback()
  assert.ok(!toasts.some(t => t.includes('已复制')), '76 失败不误报成功')
  assert.ok(toasts.some(t => t.includes('复制失败')), '76 记录页失败有提示')
  assert.equal(tp.data.feedback, true, '76 失败保留弹窗可重试')
  assert.equal(tp.data.feedbackText, '虚构反馈76', '76 文本保留')
  toasts = []
  jp.openFeedback(); jp.fbInput({ detail: { value: '虚构反馈76' } }); jp.copyFeedback()
  assert.ok(toasts.some(t => t.includes('复制失败')), '76 时光页失败有提示')
  assert.equal(jp.data.feedback, true)
  clipboardFail = false; tp.copyFeedback()
  assert.match(clipboard, /虚构反馈76/, '76 恢复后可再次复制')
  ok(76)
  // 77 反馈隐私：默认不附带照片/坐标/家庭记录/备份
  store = F.manyPhotosDb(2); store.records[0].gps = '34.25000,108.50000'; store.records[0].story = '虚构私密故事'
  clipboard = null
  tp.openFeedback(); tp.setData({ feedbackText: '按钮不好点' }); tp.copyFeedback()
  assert.ok(!/34\.25|108\.50|虚构私密故事|photoPath|\.jpg|baby-record/.test(clipboard), '77 反馈不含照片/坐标/记录')
  ok(77)
  // 78 设置返回保留浏览上下文（两入口）
  store = F.emptyDb(); navs = []
  jp = freshPage('../miniprogram/pages/journey/journey.js')
  jp.onShow(); jp.visit(2); jp.setData({ selectedDay: store.baby.birth })
  const stopBefore = jp.data.stop
  jp.goSettings(); assert.deepEqual(navs, ['/pages/settings/settings'])
  jp.onShow() // 从设置返回
  assert.equal(jp.data.stop, stopBefore, '78 时光页回看站保留')
  assert.equal(jp.data.selectedDay, store.baby.birth, '78 选中日保留')
  tp = freshPage('../miniprogram/pages/timeline/timeline.js'); tp.onShow()
  const groupsBefore = JSON.stringify(tp.data.groups)
  tp.goSettings(); tp.onShow()
  assert.equal(JSON.stringify(tp.data.groups), groupsBefore, '78 记录页返回内容一致')
  ok(78)
  // 79 无缓存连续清两次：主数据、清理队列、未知键原样
  store = F.emptyDb(); store.records = [{ id: 'x', type: 'note', ts: ts('2026-12-01', '10:00'), text: '虚构' }]
  extra = { 'baby-record-pending-cleanup-v1': [{ path: '/test/photos/a.jpg' }], 'unknown-key-xyz': { keep: 1 } }
  const sp = freshPage('../miniprogram/pages/settings/settings.js')
  relaunches = 0; toasts = []
  sp.clearCache(); sp.clearCache()
  assert.equal(store.records.length, 1, '79 主数据保留')
  assert.deepEqual(extra['baby-record-pending-cleanup-v1'], [{ path: '/test/photos/a.jpg' }], '79 清理队列保留')
  assert.deepEqual(extra['unknown-key-xyz'], { keep: 1 }, '79 未知键保持原样')
  assert.ok(toasts.every(t => t.includes('暂无可清除的缓存')), '79 白名单为空明确提示无缓存，不误报已清除')
  assert.equal(relaunches, 0, '79 无缓存不重启')
  assert.equal(sp.clearingCache, false, '79 无缓存后标记释放可再点')
  ok(79)
  // 80 清理并发与异常：重复点击不重复启动；异常不提示成功且释放标记；重启失败释放
  relaunches = 0; toasts = []
  extra = { 'tmp-cache-v1': { a: 1 }, 'unknown-key-xyz': { keep: 1 } }
  const sp2 = freshPage('../miniprogram/pages/settings/settings.js')
  sp2.clearCache(['tmp-cache-v1']); sp2.clearCache(['tmp-cache-v1']); sp2.clearCache(['tmp-cache-v1'])
  assert.equal(relaunches, 1, '80 重复点击只启动一次')
  assert.equal(toasts.filter(t => t === '缓存已清除').length, 1, '80 不重复提示完成')
  assert.equal(extra['tmp-cache-v1'], undefined, '80 白名单缓存被清')
  assert.deepEqual(extra['unknown-key-xyz'], { keep: 1 }, '80 未知键保留')
  // 异常（读存储信息失败）：不提示成功、标记释放、未知键保留，恢复后可重试
  const sp3 = freshPage('../miniprogram/pages/settings/settings.js')
  extra = { 'tmp-cache-v1': { a: 1 }, 'unknown-key-xyz': { keep: 1 } }
  infoFail = true; toasts = []; sp3.clearCache(['tmp-cache-v1']); infoFail = false
  assert.ok(toasts.some(t => t.includes('清除缓存失败')), '80 异常提示失败')
  assert.ok(!toasts.some(t => t === '缓存已清除'), '80 异常不提示成功')
  assert.equal(sp3.clearingCache, false, '80 异常后 clearingCache 释放')
  assert.deepEqual(extra['unknown-key-xyz'], { keep: 1 }, '80 异常时未知键保留')
  sp3.clearCache(['tmp-cache-v1'])
  assert.equal(extra['tmp-cache-v1'], undefined, '80 恢复后重试可清')
  // 删除异常同样不误报、释放标记
  const sp4 = freshPage('../miniprogram/pages/settings/settings.js')
  extra = { 'tmp-cache-v1': { a: 1 } }; removeFail = true; toasts = []
  sp4.clearCache(['tmp-cache-v1']); removeFail = false
  assert.ok(!toasts.some(t => t === '缓存已清除'), '80 删除异常不提示成功')
  assert.equal(sp4.clearingCache, false, '80 删除异常后标记释放')
  // 重启（reLaunch）失败释放标记；重进页面（onShow）也释放
  const sp5 = freshPage('../miniprogram/pages/settings/settings.js')
  extra = { 'tmp-cache-v1': { a: 1 } }; reLaunchFail = true; toasts = []
  sp5.clearCache(['tmp-cache-v1']); reLaunchFail = false
  assert.equal(sp5.clearingCache, false, '80 重启失败释放 clearingCache')
  assert.ok(toasts.some(t => t.includes('重启失败')), '80 重启失败如实提示')
  sp5.clearingCache = true; sp5.onShow()
  assert.equal(sp5.clearingCache, false, '80 重进页面释放 clearingCache')
  ok(80)
  // 81 暖色状态：选中/禁用/错误/空态有文字识别，残余旧色清单
  const wxss = ['miniprogram/app.wxss', 'miniprogram/pages/journey/journey.wxss', 'miniprogram/pages/timeline/timeline.wxss']
    .map(f => fs.readFileSync(f, 'utf8')).join('\n')
  assert.match(wxss, /#FFF8EF/i); assert.match(wxss, /#FF9870/i); assert.match(wxss, /#A44230/i)
  const journeyWxml = fs.readFileSync('miniprogram/pages/journey/journey.wxml', 'utf8')
  const timelineWxml = fs.readFileSync('miniprogram/pages/timeline/timeline.wxml', 'utf8')
  assert.match(timelineWxml, /item\.done \? '✓'/, '81 完成态有勾选文字')
  assert.match(timelineWxml + journeyWxml, /还没有|暂无|空/, '81 空态有文字')
  const allSrc = []
  for (const d of ['miniprogram/pages', 'miniprogram/utils'])
    for (const f of fs.readdirSync(d, { recursive: true })) if (/\.(js|wxss|wxml)$/.test(f)) allSrc.push(fs.readFileSync(path.join(d, f), 'utf8'))
  const freq = {}
  for (const c of allSrc.join('\n').match(/#[0-9a-fA-F]{6}\b/g) || []) freq[c.toLowerCase()] = (freq[c.toLowerCase()] || 0) + 1
  console.log('81 全量色值频次:', Object.entries(freq).sort((a, b) => b[1] - a[1]).map(([c, n]) => c + '×' + n).join(' '))
  assert.ok(freq['#14755e'] >= 1, '81 已完成语义绿保留且有勾选/文字')
  ok(81)

  // ---------- 第9批 82–90 工程与回归 ----------
  // 82 资源完整性：app.json 页面/图标路径与大小写
  const appJson = JSON.parse(fs.readFileSync('miniprogram/app.json', 'utf8'))
  const exactExists = p => { // 大小写敏感核对
    let cur = '.'
    for (const seg of p.split('/')) { if (!fs.readdirSync(cur).includes(seg)) return false; cur = path.join(cur, seg) }
    return true
  }
  for (const p of appJson.pages) for (const ext of ['.js', '.json', '.wxml', '.wxss'])
    assert.ok(exactExists('miniprogram/' + p + ext), '82 页面文件 ' + p + ext)
  for (const t of appJson.tabBar.list) for (const k of ['iconPath', 'selectedIconPath']) {
    assert.ok(exactExists('miniprogram/' + t[k]), '82 图标 ' + t[k])
    assert.ok(fs.statSync('miniprogram/' + t[k]).size <= 40960, '82 图标≤40KB')
  }
  assert.ok(exactExists('miniprogram/sitemap.json'), '82 sitemap 存在')
  ok(82)
  // 83 测试发现：回归入口不漏新增专项、排除网页用例
  const discovered = fs.readdirSync('tests').filter(n => n.endsWith('.cjs') && n !== 'p0-web.cjs').sort()
  assert.ok(discovered.includes('care-b3.cjs'), '83 新增专项被发现')
  assert.ok(!discovered.includes('p0-web.cjs'), '83 排除网页用例')
  assert.match(fs.readFileSync('scripts/regression.cjs', 'utf8'), /p0-web\.cjs/, '83 入口含排除规则')
  ok(83)
  // 84 失败退出：隔离目录失败套件使总入口非零并列明
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'care-b3-'))
  fs.mkdirSync(path.join(tmp, 'scripts')); fs.mkdirSync(path.join(tmp, 'tests'))
  fs.copyFileSync('scripts/regression.cjs', path.join(tmp, 'scripts/regression.cjs'))
  fs.writeFileSync(path.join(tmp, 'tests/a-ok.cjs'), 'console.log("ok")')
  fs.writeFileSync(path.join(tmp, 'tests/b-fail.cjs'), 'process.exit(3)')
  fs.writeFileSync(path.join(tmp, 'tests/p0-web.cjs'), 'process.exit(9)')
  const r84 = spawnSync(process.execPath, [path.join(tmp, 'scripts/regression.cjs')], { encoding: 'utf8' })
  assert.notEqual(r84.status, 0, '84 失败返回非零')
  assert.match(r84.stdout + r84.stderr, /b-fail\.cjs/, '84 列明失败套件')
  assert.ok(!(r84.stdout + r84.stderr).includes('=== p0-web'), '84 网页用例不跑')
  fs.rmSync(tmp, { recursive: true, force: true })
  ok(84)
  // 85 环境说明文档 + 干净目录验证
  const envDoc = fs.readFileSync('docs/测试环境说明.md', 'utf8')
  for (const kw of ['Node 20', 'node scripts/regression.cjs', 'node tests/care-b3.cjs', 'playwright', 'Asia/Shanghai'])
    assert.ok(envDoc.includes(kw), '85 环境说明含 ' + kw)
  const tmp85 = fs.mkdtempSync(path.join(os.tmpdir(), 'care-b3-clean-'))
  const r85 = spawnSync(process.execPath, [path.resolve('tests/factory.cjs')], { cwd: tmp85, encoding: 'utf8' })
  assert.equal(r85.status, 0, '85 干净目录可跑: ' + r85.stderr)
  fs.rmSync(tmp85, { recursive: true, force: true })
  ok(85)
  // 86 虚构数据工厂
  assert.equal(F.emptyDb().records.length, 0)
  assert.equal(S.sleepMinutesOnDay(F.crossYearDb().records, '2025-12-31'), 20, '86 跨年样本')
  assert.equal(S.sleepMinutesOnDay(F.crossYearDb().records, '2026-01-01'), 10)
  assert.ok(F.longTextDb().records[0].text.length > 300, '86 长文本样本')
  assert.equal(F.manyPhotosDb(7).records.filter(r => r.photoPath).length, 7, '86 多图片样本')
  ok(86)
  // 87 固定时钟注入与恢复
  const wxBefore = global.wx
  const hour = F.withFakeClock('2026-12-19T23:59:00', () => {
    assert.equal(S.todayStr(), '2026-12-19'); return new Date().getHours()
  })
  assert.equal(hour, 23)
  assert.ok(Math.abs(Date.now() - ts('2026-12-19', '23:59')) > 6e4, '87 时钟已恢复')
  assert.equal(global.wx, wxBefore, '87 wx 模拟未被替换')
  ok(87)
  // 88 长列表基线 100/1000：耗时中位数与渲染条数
  for (const n of [100, 1000]) {
    const db = F.manyRecordsDb(n); const times = []
    let rendered = 0
    for (let i = 0; i < 3; i++) {
      const t0 = process.hrtime.bigint()
      const groups = R.group(db, false)
      rendered = Object.values(groups).reduce((a, g) => a + g.logs.length, 0)
      times.push(Number(process.hrtime.bigint() - t0) / 1e6)
    }
    times.sort((a, b) => a - b)
    console.log('88 n=' + n + ' 渲染条数=' + rendered + ' 中位耗时=' + times[1].toFixed(2) + 'ms（Node ' + process.version + '）')
    assert.equal(rendered, n, '88 渲染条数=n')
    assert.ok(times[1] < 5000, '88 耗时在合理范围')
  }
  ok(88)
  // 89 连续进出 30 次计时器不泄漏
  store = F.emptyDb(); store.sleepingStart = Date.now() - 30 * 6e4
  tp = freshPage('../miniprogram/pages/timeline/timeline.js')
  let active = 0; const realSet = global.setInterval, realClear = global.clearInterval
  global.setInterval = (...a) => { active++; return realSet(...a) }
  global.clearInterval = id => { if (id) active--; return realClear(id) }
  try {
    for (let i = 0; i < 30; i++) { tp.onShow(); tp.onHide() }
    assert.equal(active, 0, '89 30次进出后无残留定时器')
    tp.onShow(); assert.equal(active, 1, '89 进入只起一个定时器'); tp.onUnload()
    assert.equal(active, 0, '89 卸载清理')
  } finally { global.setInterval = realSet; global.clearInterval = realClear }
  ok(89)
  // 90 覆盖索引
  const idx = fs.readFileSync('docs/覆盖索引.md', 'utf8')
  for (const kw of ['R-013', 'R-011', 'care-b3.cjs', 'regression.cjs', '仅模拟', '待真机'])
    assert.ok(idx.includes(kw), '90 索引含 ' + kw)
  ok(90)

  // ---------- 第10批 91–99 docs 离线原型（静态核对，交互逻辑在原型内自检） ----------
  const html = fs.readFileSync('docs/1.1.1-整合演示.html', 'utf8')
  assert.ok(!/localStorage|sessionStorage|indexedDB|fetch\(|XMLHttpRequest|wx\./.test(html), '91-99 不写存储不接业务')
  assert.ok(!/https?:\/\//.test(html), '91-99 离线无外部资源')
  for (const id of ['presetRow', 'customMl', 'editPreset', 'diaperRow', 'undoDiaper', 'sleepState',
    'summary', 'detailList', 'lastFeed', 'daySwitch', 'failBtn', 'retryBtn', 'resetBtn'])
    assert.ok(html.includes('id="' + id + '"'), '91-99 原型含 #' + id)
  for (const kw of ['常用奶量', '修改预设', '快捷尿布', '睡眠交接', '今日汇总', '最近一次', '补录', '重试', '重置', '320', '390', '虚构'])
    assert.ok(html.includes(kw), '91-99 原型含「' + kw + '」')
  // 原型内纯逻辑抽取验证：汇总/最近一次/补录隔离/失败重试不重复计数
  const logicSrc = html.match(/\/\*LOGIC-BEGIN\*\/([\s\S]*?)\/\*LOGIC-END\*\//)[1]
  const L = new Function(logicSrc + ';return {summarize,elapsedText,applySave,realtimeSleepAllowed,makeRetryItem}')()
  // 97 R-029-P 补录(历史)日禁用实时睡眠开始/结束（逻辑+静态绑定），今日合计不变
  assert.equal(L.realtimeSleepAllowed('history'), false, '97 历史日禁用实时睡眠')
  assert.equal(L.realtimeSleepAllowed('today'), true, '97 今天可用实时睡眠')
  assert.match(html, /\$\('sleepStart'\)\.disabled = !realtimeSleepAllowed\(day\)/, '97 开始按钮按日禁用')
  assert.match(html, /\$\('sleepEnd'\)\.disabled = !realtimeSleepAllowed\(day\)/, '97 结束按钮按日禁用')
  assert.match(html, /sleepEnd[\s\S]{0,200}if \(!realtimeSleepAllowed\(day\)/, '97 结束处理函数硬拦历史日')
  assert.ok(!/sleepEnd[\s\S]{0,400}day: 'today'/.test(html), '97 睡眠结束不再写死 day=today')
  // 98 R-029-P 重试保留原日期：历史日失败、切回今天重试仍落历史日，今日合计不变
  const retryItem = L.makeRetryItem('history')
  assert.equal(retryItem.day, 'history', '98 失败项保留原日期')
  const box2 = { items: [{ type: 'feed', ml: 90, day: 'today' }], savedIds: new Set() }
  assert.equal(L.applySave(box2, retryItem, true), false, '98 历史日保存失败不计数')
  assert.equal(L.applySave(box2, retryItem, false), true, '98 切回今天重试仍按原日期保存')
  assert.equal(L.summarize(box2.items, 'today').ml, 90, '97/98 今日合计不变')
  assert.equal(L.summarize(box2.items, 'history').ml, 90, '98 重试落历史日')
  // 98 R-029-P 每次独立失败独立重试 ID，同一次重试幂等；跨日期连续失败互不吞
  const failA = L.makeRetryItem('history'), failB = L.makeRetryItem('today'), failC = L.makeRetryItem('history')
  assert.notEqual(failA.id, failB.id, '98 独立失败 ID 不同')
  assert.notEqual(failA.id, failC.id, '98 同日再次独立失败 ID 也不同')
  const box3 = { items: [], savedIds: new Set() }
  assert.equal(L.applySave(box3, failA, true), false)
  assert.equal(L.applySave(box3, failA, false), true, '98 同一次重试成功')
  assert.equal(L.applySave(box3, failA, false), false, '98 同一次重试幂等不重复')
  assert.equal(L.applySave(box3, failB, true), false)
  assert.equal(L.applySave(box3, failB, false), true, '98 跨日期第二次失败可独立保存')
  assert.equal(L.applySave(box3, failC, false), true, '98 第三次独立失败可保存')
  assert.equal(L.summarize(box3.items, 'history').ml, 180)
  assert.equal(L.summarize(box3.items, 'today').ml, 90)
  const detail = [{ type: 'feed', ml: 90, day: 'today' }, { type: 'feed', ml: 120, day: 'today' },
    { type: 'diaper', day: 'today' }, { type: 'sleep', minutes: 60, day: 'today' },
    { type: 'feed', ml: 999, day: 'history' }]
  assert.deepEqual(L.summarize(detail, 'today'), { ml: 210, feeds: 2, diapers: 1, sleepMin: 60 }, '95/97 汇总只算今日')
  assert.equal(L.elapsedText(ts('2026-12-19', '23:50'), ts('2026-12-20', '00:20')), '30 分钟前', '96 跨午夜不负数')
  assert.equal(L.elapsedText(ts('2026-12-20', '00:20'), ts('2026-12-19', '23:50')), '刚刚', '96 时钟回拨不负数')
  const box = { items: [], savedIds: new Set() }
  assert.equal(L.applySave(box, { id: 'x1', type: 'feed', ml: 90, day: 'today' }, true), false, '98 模拟失败不计数')
  assert.equal(L.applySave(box, { id: 'x1', type: 'feed', ml: 90, day: 'today' }, false), true, '98 重试成功')
  assert.equal(L.applySave(box, { id: 'x1', type: 'feed', ml: 90, day: 'today' }, false), false, '98 重复提交不重复计数')
  assert.equal(L.summarize(box.items, 'today').ml, 90)
  ok('91-99')
  console.log('care-b3 64-99 ok')
}
main().catch(e => { console.error(e); process.exit(1) })
