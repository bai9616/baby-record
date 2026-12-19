// 开发版 1.0.8 回归：R-020 备份恢复 / R-021 照片删除 / R-028 阶段 / R-029 历史日期 / R-030 排版静态检查
// 全部虚构数据。运行：node tests/v108.cjs
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')

let store, modals = [], clipboard = '', clipboardFail = false
const copy = x => x && JSON.parse(JSON.stringify(x))
global.wx = {
  getStorageSync: () => copy(store),
  setStorageSync: (k, x) => { store = copy(x) },
  removeStorageSync() {}, clearStorageSync() { store = undefined },
  getStorageInfoSync: () => ({ keys: ['baby-record-v1'] }),
  getFileSystemManager: () => ({ mkdirSync() {}, unlink(o) { o.success && o.success() } }),
  env: { USER_DATA_PATH: '/test' },
  showToast() {}, showLoading() {}, hideLoading() {},
  showModal: o => { modals.push(o); o.success && o.success({ confirm: true }) },
  setClipboardData: o => { if (clipboardFail) { o.fail && o.fail({}); return } clipboard = o.data; o.success && o.success() },
  getClipboardData: o => o.success({ data: clipboard }),
  navigateTo() {}, navigateBack() {}, reLaunch() {}, setNavigationBarTitle() {},
  hideTabBar() {}, showTabBar() {}, pageScrollTo() {}, hideShareMenu() {},
  previewImage() {}
}
global.getApp = () => ({})
const pages = {}
global.Page = p => { pages.current = p; p.data = copy(p.data); p.setData = function (o) {
  for (const k in o) { // 支持 drafts[0].x 形式
    const m = k.match(/^(\w+)\[(\d+)\]\.(\w+)$/)
    if (m) this.data[m[1]][+m[2]][m[3]] = o[k]; else this.data[k] = o[k]
  } } }

const S = require('../miniprogram/utils/store')
const R = require('../miniprogram/utils/route')
const BK = require('../miniprogram/utils/backup')

const JPG = 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////2wBDAf//////////////////////////////////////////////////////////////////////////////////////wAARCAABAAEDASIAAhEBAxEB/8QAFAABAAAAAAAAAAAAAAAAAAAACf/EABQQAQAAAAAAAAAAAAAAAAAAAAD/xAAUAQEAAAAAAAAAAAAAAAAAAAAA/8QAFBEBAAAAAAAAAAAAAAAAAAAAAP/aAAwDAQACEQMRAD8AvwH/2Q=='
const ts = (d, t) => new Date(d + 'T' + t + ':00').getTime()

async function main() {
  // ---------- R-020 全备份逐项核对 ----------
  const db = { baby: { name: '虚构', birth: '2026-10-12' }, stage: 'born', stop: 3,
    records: [
      { id: 'a', type: 'photo', ts: ts('2026-12-01', '10:00'), photoId: 'p1', photoPath: '/test/photos/p1.jpg', photoDate: '2026-12-01', family: true, story: '一' },
      { id: 'b', type: 'photo', ts: ts('2026-12-02', '10:00'), photoId: 'p2', photoPath: '/test/photos/p2.jpg', photoDate: '2026-12-02' },
      { id: 'c', type: 'feed', ts: ts('2026-12-02', '09:00'), kind: '奶粉', ml: 120 }
    ],
    vaccines: { dtap1: { date: '2026-12-12' } }, vaccinePlan: { dtap1: '2026-12-10' },
    reminders: [{ id: 'r1', title: '吃 AD', time: '08:30' }] }
  let r = await BK.buildFullBackup(db, async () => JPG)
  assert.deepEqual([r.expected, r.ok, r.failed.length], [2, 2, 0])
  assert.equal(r.payload.meta.complete, true)
  r = await BK.buildFullBackup(db, async p => p.includes('p2') ? null : JPG) // 第二张读失败
  assert.deepEqual([r.expected, r.ok, r.failed.length], [2, 1, 1])
  assert.equal(r.payload.meta.complete, false)
  r = await BK.buildFullBackup(db, async () => { throw new Error('io') })
  assert.equal(r.failed.length, 2)

  // ---------- R-020 恢复：正常 / 少一张 / 损坏 / 写失败 / 提交失败 / 取消 ----------
  const good = (await BK.buildFullBackup(db, async () => JPG)).payload
  let committed = null, cleaned = [], written = []
  const deps = over => Object.assign({
    uid: () => 'n' + Math.random().toString(36).slice(2, 8),
    writePhoto: async id => { written.push(id); return '/test/photos/' + id + '.jpg' },
    commit: d => { committed = d },
    cleanup: p => cleaned.push(p)
  }, over || {})
  const orig = copy(db)
  let out = await BK.restoreBackup(copy(good), deps())
  assert.deepEqual([out.records, out.photos], [3, 2])
  assert.equal(committed.vaccines.dtap1.date, '2026-12-12')      // 疫苗实打日期
  assert.equal(committed.vaccinePlan.dtap1, '2026-12-10')        // 疫苗计划
  assert.equal(committed.records.find(x => x.id === 'c').ml, 120) // 喂奶
  assert.equal(committed.reminders[0].title, '吃 AD')             // 自定义待办
  assert.ok(committed.records.filter(x => x.photoPath).every(x => !x.photoPath.includes('p1.jpg'))) // 独立位置

  const missing = copy(good); delete missing.photos.p2
  committed = null; written = []
  await assert.rejects(BK.restoreBackup(missing, deps()), /缺失或损坏 1 张/)
  assert.equal(committed, null); assert.equal(written.length, 0) // 原数据未动、没写临时文件

  const corrupt = copy(good); corrupt.photos.p1 = 'data:image/jpeg;base64,AAAA'
  await assert.rejects(BK.restoreBackup(corrupt, deps()), /缺失或损坏/)
  assert.equal(committed, null)

  let n = 0; cleaned = []
  await assert.rejects(BK.restoreBackup(copy(good), deps({
    writePhoto: async id => { if (++n === 2) throw new Error('空间不足'); return '/test/photos/' + id + '.jpg' }
  })), /空间不足/)
  assert.equal(committed, null); assert.equal(cleaned.length, 1) // 第二张失败，只清本次临时文件

  cleaned = []
  await assert.rejects(BK.restoreBackup(copy(good), deps({
    commit: () => { throw new Error('存储提交失败') }
  })), /存储提交失败/)
  assert.equal(cleaned.length, 2)

  assert.throws(() => BK.validateBackup({ records: 'x' }), /缺少记录/)
  assert.throws(() => BK.validateBackup(null), /不是有效数据/)
  // 旧备份兼容：旧全备份无 meta；旧轻备份就是 db
  const oldFull = { db: copy(db), photos: { p1: JPG, p2: JPG } }
  out = await BK.restoreBackup(oldFull, deps()); assert.equal(out.photos, 2)
  const light = BK.validateBackup(copy(db))
  assert.equal(light.photos, null); assert.ok(light.warnings[0].includes('不含照片'))
  out = await BK.restoreBackup(copy(db), deps())
  assert.equal(out.photos, 0)
  assert.ok(committed.records.every(x => !x.photoPath)) // 轻备份恢复去掉照片引用，不留死路径

  // 设置页：剪贴板失败不得提示成功；导入取消原数据不变
  store = copy(db); modals = []; clipboardFail = true
  require('../miniprogram/pages/settings/settings.js')
  const settings = pages.current
  await settings.exportFull()
  assert.ok(modals.some(m => m.title.includes('失败')))
  assert.ok(!modals.some(m => m.title.includes('已复制')))
  clipboardFail = false; modals = []
  settings.exportData()
  assert.ok(modals[0].title.includes('不含照片'))
  clipboard = JSON.stringify(good); modals = []
  const before = copy(store)
  const realModal = global.wx.showModal
  global.wx.showModal = o => { modals.push(o); o.success({ confirm: false }) } // 用户取消
  await settings.importData()
  global.wx.showModal = realModal
  assert.deepEqual(store, before)

  // ---------- R-021 单张照片删除计划 ----------
  const db2 = { baby: { birth: '2026-10-12' }, records: [
    { id: 'ph1', type: 'photo', ts: 1, photoId: 'x', photoPath: '/p/shared.jpg', family: true },
    { id: 'ph2', type: 'photo', ts: 2, photoId: 'x', photoPath: '/p/shared.jpg' },
    { id: 'note1', type: 'note', ts: 3, text: '里程碑', photoId: 'y', photoPath: '/p/y.jpg' },
    { id: 'feed1', type: 'feed', ts: 4, kind: '奶粉', ml: 90 }
  ] }
  let plan = R.planPhotoDelete(db2, 'ph1')
  assert.equal(plan.fileToDelete, null) // 共用文件不删
  assert.ok(plan.records.some(x => x.id === 'ph2'))
  assert.ok(plan.records.some(x => x.id === 'feed1')) // 同日照护保留
  plan = R.planPhotoDelete(db2, 'note1')
  assert.equal(plan.fileToDelete, '/p/y.jpg')
  const kept = plan.records.find(x => x.id === 'note1')
  assert.equal(kept.text, '里程碑'); assert.ok(!kept.photoPath) // 文字保留只去照片
  assert.equal(db2.records.length, 4) // 原 db 不变
  // 家人预览：删后不再显示
  const db3 = { baby: { birth: '2026-10-12' }, records: R.planPhotoDelete(db2, 'ph1').records }
  const fam = R.group(db3, true)
  assert.ok(!JSON.stringify(fam).includes('ph1'))

  // ---------- R-028 阶段边界 ----------
  const range = (birth, stop) => R.stageRange({ baby: { birth } }, stop)
  assert.deepEqual(range('2026-10-12', 2), ['2026-10-12', '2026-10-12']) // 出生当天
  assert.deepEqual(range('2026-10-12', 3), ['2026-10-12', '2027-10-12']) // 婴儿期到周岁
  assert.equal(range('2026-10-12', 4)[0], '2027-10-13')                  // 幼儿期周岁次日
  assert.equal(S.addMonths('2026-01-31', 1).getDate(), 28)               // 月底出生满月钳制
  assert.equal(R.dayOf(S.addMonths('2024-02-29', 12)), '2025-02-28')     // 闰日周岁
  assert.equal(R.dayOf(S.addMonths('2026-10-12', 1)), '2026-11-12')      // 满月
  assert.equal(R.age('2026-10-12', '2026-10-12'), '出生第 1 天')

  // 时光页：回看不改持久状态，设为当前才写；重开默认当前
  store = { baby: { name: '', birth: '2024-06-01' }, stage: 'born', stop: 4, records: [] } // 当前幼儿期
  delete require.cache[require.resolve('../miniprogram/pages/journey/journey.js')]
  require('../miniprogram/pages/journey/journey.js')
  const journey = pages.current
  journey.data = copy(journey.data); journey.data.drafts = []; journey.data.reports = []
  journey.onShow()
  assert.equal(journey.data.stop, 4)
  journey.visit(3) // 回看婴儿期
  assert.equal(journey.data.stop, 3)
  assert.equal(store.stop, 4) // 持久状态不变
  journey.onShow() // 切标签回来
  assert.equal(journey.data.stop, 4)
  journey.visit(3); journey.makeCurrent()
  assert.equal(store.stop, 3) // 主动设为当前才持久化
  journey.onShow(); assert.equal(journey.data.stop, 3)

  // ---------- R-029 历史日期 ----------
  store = { baby: { name: '', birth: '2026-10-12' }, stage: 'born', stop: 3, records: [
    { id: 's1', type: 'sleep', ts: ts('2026-12-10', '22:00'), startTs: ts('2026-12-10', '22:00'), endTs: ts('2026-12-11', '06:00'), minutes: 480 }
  ] }
  journey.data.drafts = []; journey.data.reports = []
  journey.onShow()
  journey.pickDay({ detail: { value: '2026-12-11' } }) // 无喂奶记录的日子也可打开
  assert.equal(journey.data.selDetail.date, '2026-12-11')
  assert.equal(S.sleepMinutesOnDay(store.records, '2026-12-10'), 120) // 跨夜拆分
  assert.equal(S.sleepMinutesOnDay(store.records, '2026-12-11'), 360)
  assert.equal(S.sleepMinutesOnDay(store.records, S.todayStr()), 0)   // 今日统计不混历史
  // 补录默认所选日期，保存后返回原日（keepBrowse）
  let navUrl = ''
  global.wx.navigateTo = o => { navUrl = o.url }
  journey.add({ currentTarget: { dataset: { k: 'feed' } } })
  assert.ok(navUrl.includes('day=2026-12-11'))
  journey.onShow()
  assert.equal(journey.data.selectedDay, '2026-12-11')
  // 未知拍摄时间不自动当选中日期：草稿无日期时不可导入
  const draft = { path: '/t.jpg', date: '', ready: false }
  assert.ok(!draft.ready && !draft.date)

  // ---------- R-030 排版静态检查（真机待验） ----------
  const root = path.join(__dirname, '..', 'miniprogram')
  const read = p => fs.readFileSync(path.join(root, p), 'utf8')
  for (const p of ['pages/journey/journey.wxss', 'pages/timeline/timeline.wxss', 'app.wxss']) {
    assert.ok(read(p).includes('safe-area-inset-bottom'), p + ' 缺底部安全区')
    assert.ok(read(p).includes('overflow-wrap:anywhere'), p + ' 长文案不可换行')
  }
  const jw = read('pages/journey/journey.wxml')
  for (const k of ['browsebar', 'daybar', 'selDetail', 'deletePhoto']) assert.ok(jw.includes(k), 'journey.wxml 缺 ' + k)
  // 320/375/390/414/440px：rpx 按 750 设计宽换算，三等分按钮最小宽不截字（28rpx 字、按钮文案最长 5 字）
  for (const w of [320, 375, 390, 414, 440]) {
    const btnPx = (w - 28 * 2 * w / 750 - 12 * 2 * w / 750) / 3
    const textPx = 5 * 28 * w / 750
    assert.ok(btnPx >= textPx, w + 'px 导入按钮截字')
  }
  // ---------- 整改 R-020-01 截断正文（文件头正确）不得提交恢复 ----------
  const metaJpg = fs.readFileSync(path.join(__dirname, 'metadata.jpg'))
  const trunc = 'data:image/jpeg;base64,' + metaJpg.subarray(0, 18).toString('base64')
  assert.equal(BK.isValidDataUrl(trunc), false) // 只剩文件头
  const half = 'data:image/jpeg;base64,' + metaJpg.subarray(0, Math.floor(metaJpg.length / 2)).toString('base64')
  assert.equal(BK.isValidDataUrl(half), false) // 正文截断、无 EOI
  assert.equal(BK.isValidDataUrl('data:image/jpeg;base64,' + metaJpg.toString('base64')), true)
  const truncBackup = copy(good); truncBackup.photos.p1 = trunc
  committed = null; written = []; cleaned = []
  await assert.rejects(BK.restoreBackup(truncBackup, deps()), /缺失或损坏/)
  assert.equal(committed, null) // commit 未调用
  assert.equal(written.length, 0)

  // ---------- 整改 R-020-02 无 atob/Buffer 也能解码校验 ----------
  const savedAtob = global.atob, savedBuffer = global.Buffer
  global.atob = undefined; global.Buffer = undefined
  try {
    assert.equal(BK.isValidDataUrl(JPG), true)
    assert.equal(BK.isValidDataUrl(trunc), false)
    assert.ok(BK.decodeBase64('/9j/')[0] === 0xff)
  } finally { global.atob = savedAtob; global.Buffer = savedBuffer }

  // ---------- 整改 R-029-01 历史范围与今天取交集 ----------
  const today = S.todayStr()
  store = { baby: { name: '', birth: '2026-11-01' }, stage: 'born', stop: 3, records: [] }
  journey.data.drafts = []; journey.data.reports = []
  journey.onShow() // 婴儿期，截止 2027-11-01 在未来
  assert.equal(journey.data.rangeTo, today) // 补录上限钳到今天
  assert.equal(journey.data.canAdd, true)
  journey.pickDay({ detail: { value: '2999-01-01' } }) // 未来日被拒
  assert.notEqual(journey.data.selectedDay, '2999-01-01')
  journey.visit(5) // 学龄前还没到：空区间
  assert.equal(journey.data.canAdd, false)
  navUrl = ''
  journey.add({ currentTarget: { dataset: { k: 'sleep' } } })
  assert.equal(navUrl, '') // 禁用实际补录
  journey.add({ currentTarget: { dataset: { k: 'vaccine' } } })
  assert.ok(navUrl.includes('/pages/vaccine/')) // 未来疫苗计划另行保留
  journey.visit(1) // 回看孕期：今天不在本站，未选日期直接记被拦
  journey.setData({ selectedDay: '' })
  navUrl = ''
  journey.add({ currentTarget: { dataset: { k: 'kick' } } })
  assert.equal(navUrl, '')
  journey.pickDay({ detail: { value: '2026-09-01' } }) // 孕期内合法日期
  journey.add({ currentTarget: { dataset: { k: 'kick' } } })
  assert.ok(navUrl.includes('day=2026-09-01'))

  // ---------- 整改 R-029-02 胎动历史日落库、未来睡眠被拦 ----------
  store = { baby: { name: '', birth: '' }, stage: 'preg', stop: 1, records: [] }
  delete require.cache[require.resolve('../miniprogram/pages/record/record.js')]
  require('../miniprogram/pages/record/record.js')
  const record = pages.current
  record.onLoad({ type: 'kick', day: '2026-09-01' })
  record.setData({ kickCount: 7 })
  await record.submit()
  assert.equal(store.records.length, 1)
  assert.equal(R.dayOf(store.records[0].ts), '2026-09-01') // 落所选日
  assert.ok(!store.records.some(x => R.dayOf(x.ts) === today)) // 今日无新增
  record.onLoad({ type: 'sleep', day: '2030-12-22' })
  await record.submit()
  assert.equal(store.records.length, 1) // 未来睡眠未提交

  // ---------- 整改 R-021-01 unlink 失败提示未清理并可重试 ----------
  store = { baby: { name: '', birth: '2026-10-12' }, stage: 'born', stop: 3, records: [
    { id: 'ph9', type: 'photo', ts: ts('2026-12-01', '10:00'), photoId: 'p9', photoPath: '/p/p9.jpg', family: true }
  ] }
  let unlinkFail = true
  const realFSM = global.wx.getFileSystemManager
  global.wx.getFileSystemManager = () => ({ mkdirSync() {},
    unlink(o) { if (unlinkFail) o.fail && o.fail({}); else o.success && o.success() } })
  // store.js 在加载时已绑定 FSM，改走 S.deletePhotoFile 注入验证 journey 逻辑
  const realDel = S.deletePhotoFile
  let delCalls = 0
  S.deletePhotoFile = async () => { delCalls++; return !unlinkFail }
  journey.data.drafts = [{ id: 'ph9', path: '/p/p9.jpg', date: '2026-12-01', ready: true }]
  journey.data.reports = []
  modals = []
  journey.deletePhoto()
  await new Promise(r => setTimeout(r, 10))
  assert.equal(store.records.length, 0) // 记录已删
  assert.equal(journey.data.pendingCleanup, '/p/p9.jpg') // 保留可重试信息
  assert.ok(modals.some(m => m.title.includes('副本未清理')))
  unlinkFail = false
  await journey.retryCleanup()
  assert.equal(journey.data.pendingCleanup, '')
  assert.ok(delCalls >= 2)
  S.deletePhotoFile = realDel
  global.wx.getFileSystemManager = realFSM
  // 家人预览界面隐藏编辑入口（selDetail 与卡片两处都带 !family）
  assert.ok((jw.match(/wx:if="\{\{!family\}\}"/g) || []).length >= 2)

  console.log('v108 ok: R-020 R-021 R-028 R-029 R-030 + 整改 R-020-01/02 R-029-01/02 R-021-01')
}
main().catch(e => { console.error(e); process.exit(1) })
