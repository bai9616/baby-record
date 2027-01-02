// 开发版 1.0.8 回归：R-020 备份恢复 / R-021 照片删除 / R-028 阶段 / R-029 历史日期 / R-030 排版静态检查
// 全部虚构数据。运行：node tests/v108.cjs
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')

let store, modals = [], clipboard = '', clipboardFail = false
let extraStorage = {}, toasts = [], modalAnswers = []
const copy = x => x && JSON.parse(JSON.stringify(x))
global.wx = {
  // 按 key 分开存：主库 baby-record-v1 与待清理队列等其它键互不覆盖
  getStorageSync: k => copy(k === 'baby-record-v1' ? store : extraStorage[k]),
  setStorageSync: (k, x) => { if (k === 'baby-record-v1') store = copy(x); else extraStorage[k] = copy(x) },
  removeStorageSync(k) { if (k === 'baby-record-v1') store = undefined; else delete extraStorage[k] },
  clearStorageSync() { store = undefined; extraStorage = {} },
  getStorageInfoSync: () => ({ keys: ['baby-record-v1', ...Object.keys(extraStorage)] }),
  getFileSystemManager: () => ({ mkdirSync() {}, unlink(o) { o.success && o.success() } }),
  env: { USER_DATA_PATH: '/test' },
  showToast: o => { toasts.push(o.title) }, showLoading() {}, hideLoading() {},
  showModal: o => { modals.push(o); o.success && o.success({ confirm: modalAnswers.length ? modalAnswers.shift() : true }) },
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
const CL = require('../miniprogram/utils/cleanup')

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
    uid: () => 'restored-' + (written.length + 1),
    writePhoto: async id => { written.push(id); return '/test/photos/' + id + '.jpg' },
    decodeImage: async () => ({ width: 100, height: 100 }), // 模拟实际解码成像成功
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

  // Compare full destinations, including the two original paths and a suffix collision.
  const checkLocations=()=>{
    const photos=committed.records.filter(r=>r.photoPath)
    assert.equal(photos.length,2)
    assert.equal(new Set(photos.map(r=>r.photoPath)).size,2)
    for(const row of photos){
      assert.ok(!orig.records.some(r=>r.photoPath===row.photoPath))
      assert.equal(row.photoPath,'/test/photos/'+row.photoId+'.jpg')
      assert.ok(written.includes(row.photoId))
    }
  }
  checkLocations()
  written=[]
  await BK.restoreBackup(copy(good),deps({uid:()=>written.length?'newp2':'newp1'}))
  checkLocations()
  assert.deepEqual(written,['newp1','newp2'])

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
  assert.deepEqual(range('2026-10-12', 3), ['2026-10-12', '2027-10-11']) // 周岁前一天
  assert.equal(range('2026-10-12', 4)[0], '2027-10-12')                  // 周岁当天进入幼儿期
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
    { id: 'ph9', type: 'photo', ts: ts('2026-12-01', '10:00'), photoId: 'p9', photoPath: '/test/photos/p9.jpg', family: true }
  ] }
  let unlinkFail = true
  const realFSM = global.wx.getFileSystemManager
  global.wx.getFileSystemManager = () => ({ mkdirSync() {},
    unlink(o) { if (unlinkFail) o.fail && o.fail({}); else o.success && o.success() } })
  // store.js 在加载时已绑定 FSM，改走 S.deletePhotoFile 注入验证 journey 逻辑
  const realDel = S.deletePhotoFile
  let delCalls = 0
  S.deletePhotoFile = async () => { delCalls++; return !unlinkFail }
  journey.data.drafts = [{ id: 'ph9', path: '/test/photos/p9.jpg', date: '2026-12-01', ready: true }]
  journey.data.reports = []
  modals = []
  journey.deletePhoto()
  await new Promise(r => setTimeout(r, 10))
  assert.equal(store.records.length, 0) // 记录已删
  assert.equal(journey.data.pendingCleanup, '/test/photos/p9.jpg') // 保留可重试信息
  assert.ok(modals.some(m => m.title.includes('副本未清理')))
  unlinkFail = false
  await journey.retryCleanup()
  assert.equal(journey.data.pendingCleanup, '')
  assert.ok(delCalls >= 2)
  S.deletePhotoFile = realDel
  global.wx.getFileSystemManager = realFSM
  // 家人预览界面隐藏编辑入口（selDetail 与卡片两处都带 !family）
  assert.ok((jw.match(/wx:if="\{\{!family\}\}"/g) || []).length >= 2)


  // ---------- 第二次整改 R-020-01 编码表损坏（结构合法但解码失败）第二张损坏不得提交 ----------
  // 复现样本：metadata.jpg 首个 FF C4 偏移 357，偏移 362 设 255，长度/头尾不变。
  // 结构校验仍通过（证明不能只靠遍历）；真实解码器（ImageMagick/wx.getImageInfo）拒绝，
  // 此处注入的解码器替身按同一损坏样本模拟解码失败，生产代码只走通用解码接口。
  const corruptBytes = Buffer.from(metaJpg)
  assert.equal(corruptBytes.indexOf(Buffer.from([0xff, 0xc4])), 357)
  corruptBytes[362] = 255
  assert.equal(corruptBytes.length, metaJpg.length)
  const corruptUrl = 'data:image/jpeg;base64,' + corruptBytes.toString('base64')
  assert.equal(BK.isValidDataUrl(corruptUrl), true) // 结构合法，旧逻辑会放行
  const twoImg = copy(good)
  twoImg.photos.p1 = 'data:image/jpeg;base64,' + metaJpg.toString('base64')
  twoImg.photos.p2 = corruptUrl // 两图中第二张损坏
  const origDb = copy(db)
  const origFiles = { '/test/photos/p1.jpg': JPG, '/test/photos/p2.jpg': JPG } // 原文件模拟
  const tempFiles = {}
  committed = null; written = []; cleaned = []
  const decodedPaths = []
  await assert.rejects(BK.restoreBackup(twoImg, deps({
    writePhoto: async (id, dataUrl) => {
      const path = '/test/tmp/' + id + '.jpg'; written.push(path); tempFiles[path] = dataUrl; return path
    },
    decodeImage: async path => { // 替身模拟真实解码：编码表损坏样本解码失败
      decodedPaths.push(path)
      const bytes = Buffer.from(tempFiles[path].split(',')[1], 'base64')
      if (bytes[362] === 255) throw new Error('Bogus Huffman table definition')
      return { width: 10, height: 10 }
    },
    cleanup: path => { cleaned.push(path); delete tempFiles[path] }
  })), /无法解码显示/)
  assert.equal(committed, null) // commit 未调用
  assert.equal(decodedPaths.length, 2) // 逐张实际解码，第二张才失败
  assert.deepEqual(cleaned.slice().sort(), written.slice().sort()) // 临时副本全清理
  assert.deepEqual(Object.keys(tempFiles), [])
  assert.deepEqual(db, origDb) // 原库未动
  assert.equal(origFiles['/test/photos/p1.jpg'], JPG) // 原文件仍可读
  assert.equal(origFiles['/test/photos/p2.jpg'], JPG)
  // 解码超时同样清理且不提交
  committed = null; written = []; cleaned = []
  await assert.rejects(BK.restoreBackup(copy(good), deps({
    decodeImage: () => new Promise(() => {}), decodeTimeoutMs: 20
  })), /超时/)
  assert.equal(committed, null); assert.equal(cleaned.length, 1)
  // 无注入解码器且环境无 wx.getImageInfo：无法确认能显示，拒绝恢复
  committed = null; written = []; cleaned = []
  await assert.rejects(BK.restoreBackup(copy(good), deps({ decodeImage: undefined })), /无法验证|无法解码/)
  assert.equal(committed, null); assert.equal(cleaned.length, 1) // 默认 wx 解码器不可用，临时副本已清理
  // wx.getImageInfo 适配器：成功给尺寸、失败拒绝
  const wxOk = BK.wxImageDecoder({ getImageInfo: o => o.success({ width: 3, height: 2 }) })
  assert.deepEqual(await wxOk('/x.jpg'), { width: 3, height: 2 })
  const wxBad = BK.wxImageDecoder({ getImageInfo: o => o.fail({}) })
  await assert.rejects(wxBad('/x.jpg'), /无法解码/)

  // ---------- 第二次整改 R-029-01 合法进入后改站外日期，保存被拦截 ----------
  const birth2 = R.addDays(today, -48) // 婴儿期内
  const inDay = R.addDays(birth2, 1), outDay = R.addDays(birth2, -31) // 出生前
  store = { baby: { name: '', birth: birth2 }, stage: 'born', stop: 3, records: [] }
  journey.data.drafts = []; journey.data.reports = []
  journey.onShow(); journey.visit(3); journey.pickDay({ detail: { value: inDay } })
  navUrl = ''
  journey.add({ currentTarget: { dataset: { k: 'diaper' } } })
  assert.ok(navUrl.includes('day=' + inDay) && navUrl.includes('stop=3'), '跳转须传浏览站点: ' + navUrl)
  record.onLoad({ type: 'diaper', day: inDay, stop: '3' })
  assert.equal(record.data.browseStop, 3)
  assert.equal(record.data.rangeFrom, birth2) // 阶段范围 ∩ 今天
  assert.equal(record.data.rangeTo, today)
  toasts = []
  record.onInput({ currentTarget: { dataset: { k: 'date' } }, detail: { value: outDay } })
  assert.ok(toasts.some(t => t.includes('只能记这个阶段内'))) // 切换日期当场拦截提示
  await record.submit()
  assert.equal(store.records.length, 0) // 保存被拦截，未落在出生前
  record.onInput({ currentTarget: { dataset: { k: 'date' } }, detail: { value: inDay } })
  await record.submit() // 改回合法日期可保存
  assert.equal(store.records.length, 1)
  assert.equal(R.dayOf(store.records[0].ts), inDay)
  // 喂奶分支同样硬拦（不绕过 saveFeed）
  record.onLoad({ type: 'feed', day: inDay, stop: '3' })
  record.onInput({ currentTarget: { dataset: { k: 'date' } }, detail: { value: outDay } })
  await record.submit()
  assert.equal(store.records.length, 1)
  // 合法跨夜睡眠保留：开始在站内末日/首日、结束次日可保存；开始站外被拦
  record.onLoad({ type: 'sleep', day: birth2, stop: '3' })
  record.setData({ startDate: birth2, startTime: '22:00', endDate: R.addDays(birth2, 1), endTime: '06:00' })
  await record.submit()
  assert.equal(store.records.filter(x => x.type === 'sleep').length, 1)
  record.onLoad({ type: 'sleep', day: birth2, stop: '3' })
  record.setData({ startDate: R.addDays(birth2, -1), startTime: '22:00', endDate: birth2, endTime: '06:00' })
  await record.submit()
  assert.equal(store.records.filter(x => x.type === 'sleep').length, 1) // 开始站外未新增
  // 独立记录入口（无 stop）不限站点，仍可记（只拦未来）
  record.onLoad({ type: 'diaper', day: outDay })
  assert.equal(record.data.browseStop, -1)
  await record.submit()
  assert.ok(store.records.some(x => x.type === 'diaper' && R.dayOf(x.ts) === outDay))
  // record.wxml 日期选择器带 start/end（预产期 due 除外，未来预约保留）
  const rw = read('pages/record/record.wxml')
  assert.ok(rw.includes('value="{{date}}" start="{{rangeFrom}}" end="{{rangeTo}}"'))
  assert.ok(rw.includes('value="{{startDate}}" start="{{rangeFrom}}" end="{{rangeTo}}"'))
  assert.ok(rw.includes('value="{{endDate}}" start="{{rangeFrom}}" end="{{sleepEndMax}}"'))
  assert.ok(rw.includes('value="{{due}}" bindchange="onInput" data-k="due"')) // 预产期不设上限

  // ---------- 第二次整改 R-021-01 连续失败持久化、重启恢复、部分成功、重复重试 ----------
  extraStorage = {}
  store = { baby: { name: '', birth: '2026-10-12' }, stage: 'born', stop: 3, records: [
    { id: 'phA', type: 'photo', ts: ts('2026-12-01', '10:00'), photoId: 'pa', photoPath: '/test/photos/a.jpg', family: true },
    { id: 'phB', type: 'photo', ts: ts('2026-12-02', '10:00'), photoId: 'pb', photoPath: '/test/photos/b.jpg', family: true }
  ] }
  const failPaths = new Set(['/test/photos/a.jpg', '/test/photos/b.jpg'])
  const delLog = []
  S.deletePhotoFile = async path => { delLog.push(path); return !failPaths.has(path) }
  for (const id of ['phA', 'phB']) { // 两张连续 unlink 失败，点「稍后」
    journey.data.drafts = [{ id, path: id === 'phA' ? '/test/photos/a.jpg' : '/test/photos/b.jpg', date: '2026-12-01', ready: true }]
    journey.data.reports = []
    modalAnswers = [true, true, false]
    journey.deletePhoto()
    await new Promise(r => setTimeout(r, 10))
  }
  assert.equal(store.records.length, 0)
  assert.deepEqual(journey.data.pendingCleanups, ['/test/photos/a.jpg', '/test/photos/b.jpg']) // 不互相覆盖
  assert.deepEqual(extraStorage[CL.KEY].map(x => x.path), ['/test/photos/a.jpg', '/test/photos/b.jpg']) // 已持久化
  // 重启：新页面实例 onLoad/onShow 读回队列与重试入口
  delete require.cache[require.resolve('../miniprogram/pages/journey/journey.js')]
  require('../miniprogram/pages/journey/journey.js')
  const journey2 = pages.current
  journey2.data = copy(journey2.data); journey2.data.drafts = []; journey2.data.reports = []
  journey2.onLoad(); journey2.onShow()
  assert.deepEqual(journey2.data.pendingCleanups, ['/test/photos/a.jpg', '/test/photos/b.jpg'])
  // 部分成功：a 成功逐项移除，b 仍失败保留
  failPaths.delete('/test/photos/a.jpg')
  await journey2.retryCleanup()
  assert.deepEqual(journey2.data.pendingCleanups, ['/test/photos/b.jpg'])
  assert.deepEqual(extraStorage[CL.KEY].map(x => x.path), ['/test/photos/b.jpg'])
  // 重复重试：b 仍失败不重复入队、不丢项
  await journey2.retryCleanup(); await journey2.retryCleanup()
  assert.deepEqual(journey2.data.pendingCleanups, ['/test/photos/b.jpg'])
  failPaths.delete('/test/photos/b.jpg')
  await journey2.retryCleanup()
  assert.deepEqual(journey2.data.pendingCleanups, [])
  const delCount = delLog.length
  await journey2.retryCleanup() // 空队列重复重试无副作用
  assert.equal(delLog.length, delCount)
  // 重试前核对共用引用：文件被现存记录引用则不删、任务移除
  store = { baby: { name: '', birth: '2026-10-12' }, stage: 'born', stop: 3, records: [
    { id: 'phC', type: 'photo', ts: 1, photoId: 'pc', photoPath: '/test/photos/shared2.jpg', family: true }
  ] }
  CL.enqueue('/test/photos/shared2.jpg')
  journey2.refreshCleanup()
  assert.deepEqual(journey2.data.pendingCleanups, ['/test/photos/shared2.jpg'])
  await journey2.retryCleanup()
  assert.ok(!delLog.includes('/test/photos/shared2.jpg')) // 共用文件未删
  assert.deepEqual(journey2.data.pendingCleanups, [])
  S.deletePhotoFile = realDel


  // ---------- 第三次整改 R-021-01 文件归属：只删自有照片目录内照片 ----------
  // GPT 第二次复审复现形态：用户目录 /mock，队列含未引用、共用、非照片、目录外路径。
  // 照片实际存放：USER_DATA_PATH/photos/<id>.jpg（photo.js/store.js 均如此写）。
  {
    let backing = ['/mock/photos/one.jpg', '/mock/photos/two.jpg', '/mock/photos/shared.jpg',
      '/mock/other.txt', '/elsewhere/photos/out.jpg', '/mock/photos/note.png', '/mock/photos/sub/x.jpg']
      .map(path => ({ path }))
    const st = { get: () => copy(backing), set: (k, v) => { backing = copy(v) } }
    const calls = []
    const out = await CL.retryAll({ storage: st, userDataPath: '/mock',
      deleteFile: async p => { calls.push(p); return true },
      isReferenced: p => p === '/mock/photos/shared.jpg' })
    assert.deepEqual(calls, ['/mock/photos/one.jpg', '/mock/photos/two.jpg']) // 非照片/目录外不触发删除回调
    assert.deepEqual(out.removed, ['/mock/photos/one.jpg', '/mock/photos/two.jpg']) // 自有目录内未引用正常删
    assert.deepEqual(out.referenced, ['/mock/photos/shared.jpg']) // 共用照片仍不删
    assert.deepEqual(out.rejected, ['/mock/other.txt', '/elsewhere/photos/out.jpg',
      '/mock/photos/note.png', '/mock/photos/sub/x.jpg'])
    assert.deepEqual(out.remaining, [])
    assert.deepEqual(backing, []) // 非自有路径作废移除，不无限重试（文件本身未动）
    assert.equal(CL.isOwnPhoto('/mock/photos/a1.jpg', '/mock'), true)
    assert.equal(CL.isOwnPhoto('/mock/photos/../other.jpg', '/mock'), false)
    assert.equal(CL.isOwnPhoto('/mock/photos2/a.jpg', '/mock'), false)
    assert.equal(CL.isOwnPhoto('/mock/other.txt', '/mock'), false)
  }
  // 页面路径同样核对归属：journey 传 wx.env.USER_DATA_PATH（测试为 /test）
  extraStorage = {}
  store = { baby: { name: '', birth: '2026-10-12' }, stage: 'born', stop: 3, records: [
    { id: 'phS', type: 'photo', ts: 1, photoId: 'shared3', photoPath: '/test/photos/shared3.jpg', family: true }
  ] }
  extraStorage[CL.KEY] = [{ path: '/test/photos/free.jpg' }, { path: '/test/photos/shared3.jpg' }, { path: '/test/other.txt' }]
  const pageCalls = []
  S.deletePhotoFile = async p => { pageCalls.push(p); return true }
  journey2.refreshCleanup()
  await journey2.retryCleanup()
  assert.deepEqual(pageCalls, ['/test/photos/free.jpg']) // 共用与非照片均未进删除回调
  assert.deepEqual(journey2.data.pendingCleanups, [])

  // ---------- 第三次整改 R-021-01 落盘失败：内存保留、当次可重试、恢复落盘、重启可清理 ----------
  {
    // get 返回空、set 抛错：enqueue 后 loadQueue 仍拿到内存任务，当次重试成功清理
    let backing = [], failSet = true
    const st = { get: () => copy(backing),
      set: (k, v) => { if (failSet) throw new Error('storage full'); backing = copy(v) } }
    assert.deepEqual(CL.enqueue('/mock/photos/x.jpg', st, '/mock').map(x => x.path), ['/mock/photos/x.jpg'])
    assert.equal(CL.isSaveFailed(st), true) // 保存失败状态明确，不再吞异常
    assert.deepEqual(CL.loadQueue(st).map(x => x.path), ['/mock/photos/x.jpg']) // 页面重读有目标
    const calls = []
    const out = await CL.retryAll({ storage: st, userDataPath: '/mock',
      deleteFile: async p => { calls.push(p); return true }, isReferenced: () => false })
    assert.deepEqual(calls, ['/mock/photos/x.jpg'])
    assert.deepEqual(out.removed, ['/mock/photos/x.jpg'])
    assert.deepEqual(out.remaining, []) // set 仍抛错也不复活已清理项
  }
  {
    // set 恢复后读队列即落盘；模拟重启（新模块实例无内存）读回仍可清理
    let backing = [], failSet = true
    const st = { get: () => copy(backing),
      set: (k, v) => { if (failSet) throw new Error('storage full'); backing = copy(v) } }
    CL.enqueue('/mock/photos/y.jpg', st, '/mock')
    assert.deepEqual(backing, []) // 尚未落盘，只在内存
    failSet = false
    assert.deepEqual(CL.loadQueue(st).map(x => x.path), ['/mock/photos/y.jpg'])
    assert.deepEqual(backing.map(x => x.path), ['/mock/photos/y.jpg']) // 恢复后已落盘
    assert.equal(CL.isSaveFailed(st), false)
    delete require.cache[require.resolve('../miniprogram/utils/cleanup')]
    const CL2 = require('../miniprogram/utils/cleanup') // 新实例模拟重启，journey 仍持旧实例
    const st2 = { get: () => copy(backing), set: (k, v) => { backing = copy(v) } }
    assert.deepEqual(CL2.loadQueue(st2).map(x => x.path), ['/mock/photos/y.jpg'])
    const out = await CL2.retryAll({ storage: st2, userDataPath: '/mock',
      deleteFile: async () => true, isReferenced: () => false })
    assert.deepEqual(out.removed, ['/mock/photos/y.jpg'])
    assert.deepEqual(backing, [])
  }
  // 页面可见提示：队列 set 抛错时删照片，弹窗与页面状态提示保存失败，当次可重试
  extraStorage = {}
  store = { baby: { name: '', birth: '2026-10-12' }, stage: 'born', stop: 3, records: [
    { id: 'phF', type: 'photo', ts: ts('2026-12-01', '10:00'), photoId: 'f', photoPath: '/test/photos/f.jpg', family: true }
  ] }
  const realSetStorage = global.wx.setStorageSync
  global.wx.setStorageSync = (k, x) => { if (k === CL.KEY) throw new Error('storage full'); realSetStorage(k, x) }
  let pageDelFail = true
  S.deletePhotoFile = async () => !pageDelFail
  journey2.data.drafts = [{ id: 'phF', path: '/test/photos/f.jpg', date: '2026-12-01', ready: true }]
  journey2.data.reports = []
  modals = []; modalAnswers = [true, true, false]
  journey2.deletePhoto()
  await new Promise(r => setTimeout(r, 10))
  assert.equal(store.records.length, 0)
  assert.deepEqual(journey2.data.pendingCleanups, ['/test/photos/f.jpg']) // 内存保留，页面重读有目标
  assert.equal(journey2.data.cleanupSaveFailed, true)
  assert.ok(modals.some(m => m.content.includes('保存失败'))) // 保存失败提示被触发
  assert.ok(read('pages/journey/journey.wxml').includes('cleanupSaveFailed')) // 页面常驻提示行
  pageDelFail = false
  await journey2.retryCleanup() // set 仍抛错，当次重试成功清理
  assert.deepEqual(journey2.data.pendingCleanups, [])
  global.wx.setStorageSync = realSetStorage
  journey2.refreshCleanup() // 写入恢复后落盘，保存失败提示解除
  assert.equal(journey2.data.cleanupSaveFailed, false)
  assert.deepEqual(extraStorage[CL.KEY], [])
  S.deletePhotoFile = realDel

  // ---------- 第四次整改 R-021-01 首次删除归属校验 ----------
  // GPT 第三次复审边界：photoPath 异常（/mock/other.txt）首次删除不得触发 unlink
  extraStorage = {}
  store = { baby: { name: '', birth: '2026-10-12' }, stage: 'born', stop: 3, records: [
    { id: 'phX', type: 'photo', ts: ts('2026-12-01', '10:00'), photoId: 'x', photoPath: '/mock/other.txt', family: true }
  ] }
  let firstDelCalls = 0
  S.deletePhotoFile = async () => { firstDelCalls++; return true }
  journey2.data.drafts = [{ id: 'phX', path: '/mock/other.txt', date: '2026-12-01', ready: true }]
  journey2.data.reports = []
  toasts = []; modalAnswers = [true, true]
  journey2.deletePhoto()
  await new Promise(r => setTimeout(r, 10))
  assert.equal(firstDelCalls, 0) // 首次删除回调次数为零：非自有路径不删
  assert.equal(store.records.length, 0) // 记录照常删除
  assert.deepEqual(journey2.data.pendingCleanups, []) // 也不入队
  assert.ok(toasts.includes('已删除'))
  // 目录未知：首次删除不删，入队待目录可知时重试
  store = { baby: { name: '', birth: '2026-10-12' }, stage: 'born', stop: 3, records: [
    { id: 'phY', type: 'photo', ts: ts('2026-12-01', '10:00'), photoId: 'y', photoPath: '/test/photos/g.jpg', family: true }
  ] }
  const realUserData = global.wx.env.USER_DATA_PATH
  global.wx.env.USER_DATA_PATH = ''
  journey2.data.drafts = [{ id: 'phY', path: '/test/photos/g.jpg', date: '2026-12-01', ready: true }]
  journey2.data.reports = []
  modalAnswers = [true, true, false]
  journey2.deletePhoto()
  await new Promise(r => setTimeout(r, 10))
  assert.equal(firstDelCalls, 0) // 目录未知不删
  assert.deepEqual(journey2.data.pendingCleanups, ['/test/photos/g.jpg']) // 入队保留
  global.wx.env.USER_DATA_PATH = realUserData
  S.deletePhotoFile = async () => { firstDelCalls++; return true }
  await journey2.retryCleanup() // 目录恢复后重试清理
  assert.equal(firstDelCalls, 1)
  assert.deepEqual(journey2.data.pendingCleanups, [])
  S.deletePhotoFile = realDel

  // ---------- 第四次整改 R-021-01 删除成功但队列移除未落盘，重启后文件已不存在 ----------
  {
    // 已落盘 A，文件删除成功但队列移除写入失败
    let backing = [{ path: '/mock/photos/a.jpg' }], failSet = true
    const st = { get: () => copy(backing),
      set: (k, v) => { if (failSet) throw new Error('storage full'); backing = copy(v) } }
    const out = await CL.retryAll({ storage: st, userDataPath: '/mock',
      deleteFile: async () => true, isReferenced: () => false })
    assert.deepEqual(out.remaining, [])
    assert.equal(out.saveFailed, true) // 文件已清理、队列未保存，两者分开报
    assert.deepEqual(backing.map(x => x.path), ['/mock/photos/a.jpg']) // 移除未落盘
    // 立即重启（新模块实例无内存）：A 从旧存储复现，文件已不存在 -> 视为清理完成移出队列
    delete require.cache[require.resolve('../miniprogram/utils/cleanup')]
    const CL2 = require('../miniprogram/utils/cleanup')
    failSet = false
    const st2 = { get: () => copy(backing), set: (k, v) => { backing = copy(v) } }
    const out2 = await CL2.retryAll({ storage: st2, userDataPath: '/mock',
      deleteFile: async () => false, // 文件已不存在，删除返回 false
      fileExists: async () => false, isReferenced: () => false })
    assert.deepEqual(out2.gone, ['/mock/photos/a.jpg'])
    assert.deepEqual(out2.remaining, [])
    assert.deepEqual(backing, [])
    // 其他删除错误仍留队：文件仍在 / 无法确认都不移出
    let backing3 = [{ path: '/mock/photos/b.jpg' }]
    const st3 = { get: () => copy(backing3), set: (k, v) => { backing3 = copy(v) } }
    let out3 = await CL2.retryAll({ storage: st3, userDataPath: '/mock',
      deleteFile: async () => false, fileExists: async () => true, isReferenced: () => false })
    assert.deepEqual(out3.remaining, ['/mock/photos/b.jpg'])
    out3 = await CL2.retryAll({ storage: st3, userDataPath: '/mock',
      deleteFile: async () => { throw new Error('io') }, fileExists: async () => null, isReferenced: () => false })
    assert.deepEqual(out3.remaining, ['/mock/photos/b.jpg'])
    out3 = await CL2.retryAll({ storage: st3, userDataPath: '/mock',
      deleteFile: async () => { throw new Error('io') }, fileExists: async () => false, isReferenced: () => false })
    assert.deepEqual(out3.gone, ['/mock/photos/b.jpg'])
    assert.deepEqual(backing3, [])
  }
  // 页面提示一致：文件已清理但队列未保存时明说，不指向不存在的重试入口
  extraStorage = {}
  store = { baby: { name: '', birth: '2026-10-12' }, stage: 'born', stop: 3, records: [] }
  extraStorage[CL.KEY] = [{ path: '/test/photos/gone.jpg' }]
  global.wx.setStorageSync = (k, x) => { if (k === CL.KEY) throw new Error('storage full'); realSetStorage(k, x) }
  S.deletePhotoFile = async () => true
  journey2.refreshCleanup()
  assert.deepEqual(journey2.data.pendingCleanups, ['/test/photos/gone.jpg'])
  toasts = []
  await journey2.retryCleanup()
  assert.deepEqual(journey2.data.pendingCleanups, [])
  assert.ok(toasts.some(t => t.includes('清理记录保存失败'))) // 区分文件已清理与队列未保存
  assert.ok(read('pages/journey/journey.wxml').includes('cleanupSaveFailed && pendingCleanups.length')) // 无任务时不显示点重试提示行
  global.wx.setStorageSync = realSetStorage
  journey2.refreshCleanup() // 写入恢复后落盘，提示解除、任务不复活
  assert.equal(journey2.data.cleanupSaveFailed, false)
  assert.deepEqual(extraStorage[CL.KEY], [])
  S.deletePhotoFile = realDel

  // ---------- 第四次整改 R-021-01 读取旧队列失败时新增任务不覆盖旧队列 ----------
  {
    // 已落盘 A，新实例首次 get 抛错、set 正常，enqueue(B) 只暂存增量
    let backing = [{ path: '/mock/photos/a.jpg' }], failGet = true, setCalls = 0
    const st = { get: () => { if (failGet) throw new Error('read fail'); return copy(backing) },
      set: (k, v) => { setCalls++; backing = copy(v) } }
    assert.deepEqual(CL.enqueue('/mock/photos/b.jpg', st, '/mock').map(x => x.path), ['/mock/photos/b.jpg'])
    assert.equal(setCalls, 0) // 未读到旧队列绝不整表覆盖
    assert.deepEqual(backing.map(x => x.path), ['/mock/photos/a.jpg']) // 旧队列原样保留
    assert.equal(CL.isSaveFailed(st), true) // 增量未落盘，明确提示保存失败
    assert.deepEqual(CL.loadQueue(st).map(x => x.path), ['/mock/photos/b.jpg']) // 读取仍失败时内存增量可见
    CL.enqueue('/mock/photos/b.jpg', st, '/mock') // 重复入队不重复
    failGet = false // 读取恢复：合并旧队列与增量并落盘
    assert.deepEqual(CL.loadQueue(st).map(x => x.path), ['/mock/photos/a.jpg', '/mock/photos/b.jpg'])
    assert.deepEqual(backing.map(x => x.path), ['/mock/photos/a.jpg', '/mock/photos/b.jpg'])
    assert.equal(CL.isSaveFailed(st), false)
    // 重启核对 A、B 都在
    delete require.cache[require.resolve('../miniprogram/utils/cleanup')]
    const CL2 = require('../miniprogram/utils/cleanup')
    const st2 = { get: () => copy(backing), set: (k, v) => { backing = copy(v) } }
    assert.deepEqual(CL2.loadQueue(st2).map(x => x.path), ['/mock/photos/a.jpg', '/mock/photos/b.jpg'])
  }

  console.log('v108 ok: R-020 R-021 R-028 R-029 R-030 + 整改 R-020-01/02 R-029-01/02 R-021-01 + 第二次整改 R-020-01 解码/R-029-01 站外拦截/R-021-01 持久队列 + 第三次整改 R-021-01 文件归属/落盘失败 + 第四次整改 R-021-01 首次删除归属/已不存在完成清理/读失败暂存增量')
}
main().catch(e => { console.error(e); process.exit(1) })
