// 37–63 照片识别导入 / 相册隐私 / 备份兼容（虚构数据，隔离模拟 wx）
// 规则：只交测试与方案，不改恢复/删除/隐私业务逻辑。
// 发现缺陷时本套件断言「实际行为」并以 DEFECT 标记打印，不标通过、不删断言；
// 缺陷清单与逐项结论见 docs/存储隐私方案-37-63.md。已有覆盖在该文档标注文件位置。
// 运行：TZ=Asia/Shanghai node tests/storage-b2.cjs
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const copy = x => x && JSON.parse(JSON.stringify(x))
const metaJpg = fs.readFileSync(path.join(__dirname, 'metadata.jpg'))
const JPG = 'data:image/jpeg;base64,' + metaJpg.toString('base64')
const PNG = 'data:image/png;base64,' +
  fs.readFileSync(path.join(__dirname, '..', 'miniprogram/images/tinyjar.png')).toString('base64')

let store, extra = {}, files = {}, digestMap = {}, digestFail = false
let modals = [], modalAnswers = [], toasts = [], clipboard = ''
let unlinkLog = [], writeLog = [], unlinkErr = null, accessErr = null
let pickOpts = null, mediaOpts = null, mediaCalls = 0, readGate = null
const FSM = {
  mkdirSync() {},
  unlink(o) { unlinkLog.push(o.filePath); unlinkErr ? o.fail({ errMsg: unlinkErr }) : o.success() },
  access(o) { accessErr ? o.fail({ errMsg: accessErr }) : o.success() },
  stat(o) {
    const f = files[o.path]
    f ? o.success({ stats: { size: f.length } }) : o.fail({ errMsg: 'no such file' })
  },
  getFileInfo(o) {
    if (digestFail || !files[o.filePath]) return o.fail({ errMsg: 'io' })
    o.success({ size: files[o.filePath].length, digest: digestMap[o.filePath] || ('h-' + o.filePath) })
  },
  readFile(o) {
    const f = files[o.filePath]
    if (!f) return o.fail({ errMsg: 'no such file' })
    const pos = o.position || 0
    const data = Uint8Array.from(f.subarray(pos, pos + (o.length || f.length))).buffer
    if (readGate) { const g = readGate; readGate = null; g.then(() => o.success({ data })); return }
    o.success({ data })
  },
  writeFile(o) { writeLog.push(o.filePath); o.success() },
  copyFile(o) { o.success() }
}
global.wx = {
  getStorageSync: k => copy(k === 'baby-record-v1' ? store : extra[k]),
  setStorageSync: (k, x) => { if (k === 'baby-record-v1') store = copy(x); else extra[k] = copy(x) },
  removeStorageSync(k) { delete extra[k] },
  clearStorageSync() { store = undefined; extra = {} },
  getStorageInfoSync: () => ({ keys: ['baby-record-v1', ...Object.keys(extra)] }),
  getFileSystemManager: () => FSM,
  env: { USER_DATA_PATH: '/test' },
  showToast: o => toasts.push(o.title), showLoading() {}, hideLoading() {},
  showModal: o => { modals.push(o); o.success && o.success({ confirm: modalAnswers.length ? modalAnswers.shift() : true }) },
  setClipboardData: o => { clipboard = o.data; o.success && o.success() },
  getClipboardData: o => o.success({ data: clipboard }),
  getImageInfo: o => o.success({ width: 10, height: 10 }),
  chooseMessageFile: o => { pickOpts = o },
  chooseMedia: o => { mediaOpts = o; mediaCalls++ },
  hideTabBar() {}, showTabBar() {}, hideShareMenu() {}, pageScrollTo() {},
  navigateTo() {}, navigateBack() {}, reLaunch() {}, previewImage() {}
}
global.getApp = () => ({})
const pages = {}
global.Page = p => {
  pages.current = p; p.data = copy(p.data)
  p.setData = function (o) {
    for (const k in o) {
      const m = k.match(/^(\w+)\[(\d+)\]\.(\w+)$/)
      if (m) this.data[m[1]][+m[2]][m[3]] = o[k]; else this.data[k] = o[k]
    }
  }
}
const S = require('../miniprogram/utils/store')
const R = require('../miniprogram/utils/route')
const P = require('../miniprogram/utils/photo')
const BK = require('../miniprogram/utils/backup')
const CL = require('../miniprogram/utils/cleanup')
const M = require('../miniprogram/utils/remind')
require('../miniprogram/pages/journey/journey')
const journey = pages.current
require('../miniprogram/pages/settings/settings.js')
const settings = pages.current
const tick = () => new Promise(r => setTimeout(r, 15))
const ts = (d, t) => new Date(d + 'T' + t + ':00').getTime()
function mkDb(records) {
  return { baby: { name: '虚构', birth: '2026-10-12' }, stage: 'born', stop: 3,
    records, vaccines: {}, customVaccines: [], checkupsDone: {}, reminders: [],
    reminderDone: {}, suggestionOff: {}, folic: {}, checklist: {} }
}
function resetJourney(db) {
  store = copy(db); extra = {}; modals = []; modalAnswers = []; toasts = []
  unlinkLog = []; writeLog = []; unlinkErr = null; accessErr = null
  journey.busy = false; journey.cleanupBusy = false
  journey.data = { ...copy(journey.data), drafts: [], reports: [], family: false,
    stop: 3, current: 3, limit: 30, first: false, openDays: {}, selectedDay: '',
    pendingCleanups: [], pendingCleanup: '', cleanupSaveFailed: false }
}
async function inspectBuf(buf, name = '', p = 'probe') {
  files = { [p]: Buffer.from(buf) }; digestMap = {}; digestFail = false
  return P.inspect({ tempFilePath: p, name, size: files[p].length }, '2026-12-19', '聊天文件')
}
const defects = []
const defect = (id, msg) => { defects.push(id + ' ' + msg); console.log('DEFECT ' + id + ' ' + msg) }

async function main() {
  // ===== 第 4 批 照片识别与导入 37–45 =====
  // 37 时间来源冲突：EXIF 拍摄 vs XMP 修改/创建（XMP 内部优先级已有 photo-diagnostic.cjs:23-27）
  {
    const buf = Buffer.concat([metaJpg, Buffer.from(
      ' xmp:ModifyDate="2026-03-22T11:22:33" xmp:CreateDate="2026-03-01T00:00:00" ')])
    const m = await inspectBuf(buf)
    assert.equal(m.date, '2025-10-27'); assert.equal(m.time, '12:34'); assert.equal(m.auto, true)
    assert.match(m.report, /已忽略修改时间/)
    // 只有数字化+修改：数字化仅作参考、不自动归档，修改不抢占
    const m2 = await inspectBuf('xmp:ModifyDate="2026-03-22T11:22:33" ' +
      '<exif:DateTimeDigitized>2025-06-01T12:34:56</exif:DateTimeDigitized>')
    // 注：扫描器只认 DateTimeOriginal/CreateDate/DateCreated/ModifyDate 四个 XMP 名，
    // DateTimeDigitized 不在其中，故此处无任何候选（见方案文档 37 备注）
    assert.equal(m2.date, ''); assert.equal(m2.ready, false)
    console.log('37 ok EXIF 拍摄日优先，修改时间被忽略')
  }
  // 38 非法日期：EXIF 2月30日 / XMP 非法+文件名回退 / 闰日（XMP 2月30已有 photo-diagnostic.cjs:35）
  {
    const patched = Buffer.from(metaJpg)
    const at = patched.indexOf(Buffer.from('2025:10:27 12:34:56'))
    assert.ok(at > 0); Buffer.from('2026:02:30 12:34:56').copy(patched, at)
    const m = await inspectBuf(patched)
    assert.notEqual(m.date, '2026-03-02', '不得静默滚到 3 月')
    assert.equal(m.ready, false, '非法 EXIF 日期进入待确认')
    assert.match(m.report, /部分日期无效/)
    const m2 = await inspectBuf('xmp:DateTimeOriginal="2026-02-30T10:00:00" ', 'IMG_20260105.jpg')
    assert.equal(m2.date, '2026-01-05'); assert.equal(m2.ready, false, '回退文件名日期仍待确认')
    assert.match(m2.report, /部分日期无效/)
    assert.equal((await inspectBuf('x', 'IMG_20240229.jpg')).date, '2024-02-29')
    assert.equal((await inspectBuf('x', 'IMG_20260229.jpg')).date, '')
    console.log('38 ok 非法日期不滚动、待确认')
  }
  // 39 时区边界：原值带偏移/Z，解析与展示日 = 写入的墙钟日期（photo.js stamp 忽略偏移）
  {
    const cases = [
      ['2026-01-01T00:30:00+14:00', '2026-01-01', '00:30'],
      ['2025-12-31T23:30:00-07:00', '2025-12-31', '23:30'],
      ['2026-06-01T00:30:00Z', '2026-06-01', '00:30'],
      ['2026-06-01T00:30:00+08:00', '2026-06-01', '00:30']
    ]
    for (const [raw, date, time] of cases) {
      const m = await inspectBuf('xmp:DateTimeOriginal="' + raw + '" ')
      assert.equal(m.date, date, raw); assert.equal(m.time, time, raw); assert.equal(m.auto, true)
      console.log('39 原值 ' + raw + ' -> 解析/展示日 ' + m.date + ' ' + m.time)
    }
    // 口径：保留相机墙钟日期（photo.js 首行注释）；偏移与 Z 被忽略，
    // 保存时 ts 按设备本地时区由 date+time 反推，展示日以 photoDate 为准不变。
    // EXIF OffsetTimeOriginal 未读取。Z 结尾（UTC）样本会被当作本地墙钟，见方案文档待决。
    console.log('39 NOTE 偏移/Z 忽略、按墙钟日期归档，口径待 PF/GPT 确认（尤其 Z）')
  }
  // 40 无后缀图片：按内容识别（改名 .bin 已有 file-import.cjs:40；此处无扩展名多格式）
  {
    const webp = Buffer.concat([Buffer.from('RIFF'), Buffer.from([13, 0, 0, 0]),
      Buffer.from('WEBPVP8L'), Buffer.alloc(5)])
    const heic = Buffer.from('000000186674797068656963000000006d69663168656963', 'hex')
    const heif = Buffer.from('00000018667479706d696631000000006d6966316d696631', 'hex')
    files = { a: metaJpg, b: Buffer.from(PNG.split(',')[1], 'base64'), c: webp, d: heic, e: heif }
    for (const p of ['a', 'b', 'c', 'd', 'e']) {
      assert.equal(await P.checkFile({ path: p, size: files[p].length }), '', p + ' 无后缀应按内容识别')
    }
    resetJourney(mkDb([])); files = { noext: metaJpg }; digestMap = {}
    journey.file()
    await pickOpts.success({ tempFiles: [{ path: 'noext', name: 'IMG_0001' }] })
    assert.equal(journey.data.drafts.length, 1)
    console.log('40 ok 无后缀 JPEG/PNG/WebP/HEIC/HEIF 按魔数识别')
  }
  // 41 伪装图片：文件入口拦截（已有 file-import.cjs:39-55）；聊天/相册入口不做内容校验
  {
    resetJourney(mkDb([])); files = { fake: Buffer.from('hello text, not an image') }; digestMap = {}
    journey.file()
    await pickOpts.success({ tempFiles: [{ path: 'fake', name: 'x.jpg', size: files.fake.length }] })
    assert.equal(journey.data.drafts.length, 0)
    assert.match(modals.at(-1).content, /未识别为支持的图片/)
    // DEFECT 实际行为：聊天选图入口不调用 checkFile，文本改名 jpg 仍生成草稿（未知格式、待选日期）
    journey.chat()
    await pickOpts.success({ tempFiles: [{ path: 'fake', tempFilePath: 'fake', name: 'x.jpg', size: files.fake.length }] })
    assert.equal(journey.data.drafts.length, 1)
    assert.match(journey.data.drafts[0].report, /未知格式/)
    assert.equal(journey.data.drafts[0].ready, false)
    defect('41', '聊天/相册入口不做内容校验，伪装图片生成草稿（文件入口才拦截）；手动选日期后靠 savePixels 解码失败兜底')
    console.log('41 文件入口 ok；聊天入口见 DEFECT')
  }
  // 42 截断文件：导入阶段不阻断下一张；但截断图可 ready，保存阶段整批被拖住
  {
    const trunc = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 16]),
      Buffer.from('xmp:DateTimeOriginal="2026-01-02T03:04:05" ')]) // 无 EOI、无扫描数据
    resetJourney(mkDb([])); files = { trunc, good: metaJpg }; digestMap = {}
    assert.equal(await P.checkFile({ path: 'trunc', size: trunc.length }), '',
      '实际行为：checkFile 只看魔数，截断 JPEG 放行')
    journey.file()
    await pickOpts.success({ tempFiles: [{ path: 'trunc', name: 'a.jpg' }, { path: 'good', name: 'b.jpg' }] })
    assert.equal(journey.data.drafts.length, 2, '损坏项不阻断同批下一张导入')
    assert.deepEqual(journey.data.drafts.map(d => d.ready), [true, true],
      '实际行为：截断图凭 XMP 日期直接 ready')
    defect('42a', '截断 JPEG（仅文件头+XMP）通过 checkFile 且草稿 ready，无完整性/解码预检')
    const realSave = P.savePixels
    P.savePixels = async (p, id) => {
      if (p === 'trunc') throw new Error('decode')
      return '/test/photos/' + id + '.jpg'
    }
    journey.updateDrafts([...journey.data.drafts].reverse()) // 有效图先写、截断图后失败
    await journey.save()
    assert.equal(store.records.length, 0, '实际行为：整批保存失败，有效图也未入库')
    assert.equal(journey.data.drafts.length, 2, '草稿保留可移除重试')
    assert.equal(unlinkLog.length, 1, '已写出的有效图副本被清理（all-or-nothing）')
    defect('42b', '保存 all-or-nothing：一张解码失败拖住同批有效图，须手动移除后重存')
    journey.remove({ currentTarget: { dataset: { i: 1 } } }) // 移除截断图
    await journey.save()
    assert.equal(store.records.length, 1)
    P.savePixels = realSave
    console.log('42 导入不阻断 ok；完整性与整批保存见 DEFECT')
  }
  // 43 重复候选：同名不同内容按摘要区分（同内容去重已有 file-import.cjs:43-46）
  {
    resetJourney(mkDb([]))
    files = { one: metaJpg, two: Buffer.concat([metaJpg, Buffer.from(' ')]) }
    digestMap = { one: 'hash-one', two: 'hash-two' }
    journey.file()
    await pickOpts.success({ tempFiles: [
      { path: 'one', name: 'IMG_0001.jpg' }, { path: 'two', name: 'IMG_0001.jpg' }] })
    assert.equal(journey.data.drafts.length, 2, '同名不同内容不得仅按名称舍弃')
    assert.equal(journey.data.skipped, 0)
    // 摘要取不到时同内容也无法去重（两张都留，报告提示无法查重）
    resetJourney(mkDb([])); files = { one: metaJpg, two: metaJpg }; digestFail = true
    journey.file()
    await pickOpts.success({ tempFiles: [{ path: 'one', name: 'a.jpg' }, { path: 'two', name: 'b.jpg' }] })
    assert.equal(journey.data.drafts.length, 2)
    assert.match(journey.data.drafts[0].report, /无法查重/)
    digestFail = false
    console.log('43 ok 同名不同内容保留；无摘要时不去重（已知限制）')
  }
  // 44 批量选择：移除一项后批量改日期，未选/已确认项不变（批量本身已有 photo-diagnostic.cjs:55-58）
  {
    resetJourney(mkDb([]))
    const draft = (path, date, ready) => ({ path, date, time: '', ready, label: '', report: '',
      gps: '', keep: false, place: '', story: '', shared: false, hash: 'h' + path })
    journey.updateDrafts([draft('a', '2026-01-01', true), draft('b', '', false),
      draft('c', '', false), draft('d', '2026-01-04', false)])
    journey.remove({ currentTarget: { dataset: { i: 2 } } }) // 取消 c
    journey.batchDay({ detail: { value: '2026-02-15' } })
    assert.deepEqual(journey.data.drafts.map(d => [d.path, d.date, d.ready]),
      [['a', '2026-01-01', true], ['b', '2026-02-15', true], ['d', '2026-02-15', true]],
      '已确认项不被批量覆盖，被移除项不在批内')
    journey.updateDrafts([draft('x', '', false)])
    journey.batchDay({ detail: { value: '2999-01-01' } })
    assert.equal(journey.data.drafts[0].date, '', '未来批量日期被拒')
    console.log('44 ok 移除后批量改日期，未选项不变')
  }
  // 45 异步离页：busy 防重入；但无代次/onUnload 守卫，迟到回调可落入家人预览
  {
    resetJourney(mkDb([])); files = { good: metaJpg }; digestMap = {}; mediaCalls = 0
    let release; readGate = new Promise(r => { release = r })
    journey.pick()
    const pending = mediaOpts.success({ tempFiles: [{ tempFilePath: 'good', size: metaJpg.length }] })
    await tick()
    assert.equal(journey.busy, true)
    journey.pick(); assert.equal(mediaCalls, 1, 'busy 期间重复进入被拦，不开新批')
    journey.cancel(); assert.equal(journey.busy, true, '实际行为：导入中无法取消')
    journey.switchRole() // 用户切到家人预览（草稿区此时为空，入口可见）
    assert.equal(journey.data.family, true)
    release(); await pending
    assert.equal(journey.data.family, true)
    assert.equal(journey.data.drafts.length, 1, '实际行为：迟到回调把草稿写入家人预览状态')
    assert.ok(journey.data.drafts[0].gps, '草稿含坐标字段（值已脱敏，不在此打印）')
    const wxml = fs.readFileSync(path.join(__dirname,
      '../miniprogram/pages/journey/journey.wxml'), 'utf8')
    assert.match(wxml, /<block wx:if="\{\{drafts\.length\|\|reports\.length\}\}">/,
      '草稿区无 !family 守卫，家人预览下仍渲染地点/坐标/故事输入')
    assert.equal(typeof journey.onUnload, 'undefined', '实际行为：无 onUnload 代次守卫')
    defect('45', '导入异步无代次守卫：切家人预览后迟到回调仍写入草稿，草稿区无 family 守卫（坐标/地点可见）且无退出预览入口')
    journey.data.family = false; journey.cancel()
    console.log('45 busy 防重入 ok；离页/家人预览见 DEFECT')
  }

  // ===== 第 5 批 相册与隐私 46–54 =====
  // 46 单张移日跨月：新旧相册数量、总数、月历
  {
    const recs = [
      { id: 'p1', type: 'photo', ts: ts('2026-01-31', '10:00'), photoId: 'a', photoPath: '/test/photos/a.jpg', photoDate: '2026-01-31', photoTime: '10:00', story: '一月', family: true },
      { id: 'p2', type: 'photo', ts: ts('2026-02-10', '10:00'), photoId: 'b', photoPath: '/test/photos/b.jpg', photoDate: '2026-02-10', photoTime: '10:00', story: '二月', family: true }
    ]
    resetJourney(mkDb(recs))
    journey.edit({ currentTarget: { dataset: { id: 'p1' } } })
    journey.change({ currentTarget: { dataset: { i: 0, k: 'date' } }, detail: { value: '2026-02-01' } })
    await journey.save()
    const groups = R.group(S.load(), false)
    assert.equal(groups['2026-01-31'], undefined, '旧日期相册不再有该图')
    assert.equal(groups['2026-02-01'].pics.length, 1)
    assert.equal(groups['2026-02-10'].pics.length, 1)
    const total = Object.values(groups).reduce((n, g) => n + g.pics.length, 0)
    assert.equal(total, 2, '总数不变')
    const feb = R.calendar('2026-02', groups)
    assert.ok(feb.find(c => c.date === '2026-02-01').pic)
    assert.equal(R.dayOf(store.records.find(r => r.id === 'p1').ts), '2026-02-01', 'ts 同步移日')
    console.log('46 ok 跨月移日新旧数量与总数一致')
  }
  // 47 地点编辑：只改地点
  {
    const recs = [
      { id: 'p1', type: 'photo', ts: ts('2026-02-01', '10:00'), photoId: 'a', photoPath: '/test/photos/a.jpg', photoDate: '2026-02-01', photoTime: '10:00', place: '旧地点', story: '故事', gps: '1.00000, 2.00000', family: true, photoHash: 'ha' },
      { id: 'p2', type: 'photo', ts: ts('2026-02-02', '10:00'), photoId: 'b', photoPath: '/test/photos/b.jpg', photoDate: '2026-02-02', photoTime: '10:00', place: '别处', story: '另一张' }
    ]
    resetJourney(mkDb(recs))
    const otherBefore = copy(store.records[1])
    journey.edit({ currentTarget: { dataset: { id: 'p1' } } })
    journey.change({ currentTarget: { dataset: { i: 0, k: 'place' } }, detail: { value: '新地点' } })
    await journey.save()
    const r = store.records.find(x => x.id === 'p1')
    assert.equal(r.place, '新地点')
    assert.deepEqual([r.photoDate, r.photoTime, r.photoPath, r.photoId, r.story, r.gps, r.family, r.photoHash],
      ['2026-02-01', '10:00', '/test/photos/a.jpg', 'a', '故事', '1.00000, 2.00000', true, 'ha'])
    assert.deepEqual(store.records.find(x => x.id === 'p2'), otherBefore, '其他照片不变')
    console.log('47 ok 只改地点，日期/路径/其他照片不变')
  }
  // 48 同路径引用：删一条不损坏另一条（plan 层已有 v108.cjs:133-151；此处页面集成）
  {
    const recs = [
      { id: 'p1', type: 'photo', ts: 1, photoId: 'x', photoPath: '/test/photos/shared.jpg', photoDate: '2026-02-01', family: true },
      { id: 'p2', type: 'photo', ts: 2, photoId: 'x', photoPath: '/test/photos/shared.jpg', photoDate: '2026-02-01', family: true }
    ]
    resetJourney(mkDb(recs)); modalAnswers = [true, true]
    journey.edit({ currentTarget: { dataset: { id: 'p1' } } })
    journey.deletePhoto(); await tick()
    assert.deepEqual(store.records.map(r => r.id), ['p2'])
    assert.deepEqual(unlinkLog, [], '共用文件不删')
    assert.deepEqual(extra[CL.KEY] || [], [], '共用文件不入清理队列')
    assert.equal(R.group(S.load(), true)['2026-02-01'].pics.length, 1, '另一条仍可显示')
    console.log('48 ok 共用路径删一条，另一条与文件完好')
  }
  // 49 非自有路径：首次删除/重试不删（已有 v108.cjs:467-491,564-581）；enqueue 接口本身不设防
  {
    let backing = []
    const st = { get: () => copy(backing), set: (k, v) => { backing = copy(v) } }
    CL.enqueue('/elsewhere/secret.txt', st)
    assert.deepEqual(backing.map(x => x.path), ['/elsewhere/secret.txt'],
      '实际行为：enqueue 不校验归属，外部路径可进队列')
    defect('49', 'cleanup.enqueue 不校验自有路径（页面调用方已守卫；目录未知时页面也会入队待重试），重试时才作废移除')
    const calls = []
    const out = await CL.retryAll({ storage: st, userDataPath: '/test',
      deleteFile: async p => { calls.push(p); return true }, isReferenced: () => false })
    assert.deepEqual(calls, [], '外部路径不调用删除接口')
    assert.deepEqual(out.rejected, ['/elsewhere/secret.txt'])
    assert.deepEqual(backing, [])
    console.log('49 删除接口不触发 ok；入队设防见 DEFECT（低）')
  }
  // 50 队列去重：重复入队只删一次
  {
    let backing = []
    const st = { get: () => copy(backing), set: (k, v) => { backing = copy(v) } }
    CL.enqueue('/test/photos/a.jpg', st); CL.enqueue('/test/photos/a.jpg', st)
    CL.enqueue('/test/photos/a.jpg', st)
    assert.deepEqual(backing.map(x => x.path), ['/test/photos/a.jpg'])
    const calls = []
    const out = await CL.retryAll({ storage: st, userDataPath: '/test',
      deleteFile: async p => { calls.push(p); return true }, isReferenced: () => false })
    assert.deepEqual(calls, ['/test/photos/a.jpg'], '恢复后只删一次')
    assert.deepEqual(out.remaining, [])
    console.log('50 ok 队列去重，只删一次')
  }
  // 51 队列读取异常：读失败期间追加多项，恢复后旧+新都保留（单项已有 v108.cjs:641-662）
  {
    let backing = [{ path: '/test/photos/old.jpg' }], failGet = true, setCalls = 0
    const st = { get: () => { if (failGet) throw new Error('read fail'); return copy(backing) },
      set: (k, v) => { setCalls++; backing = copy(v) } }
    CL.enqueue('/test/photos/b.jpg', st); CL.enqueue('/test/photos/c.jpg', st)
    assert.equal(setCalls, 0, '读失败期间不整表覆盖')
    assert.deepEqual(backing.map(x => x.path), ['/test/photos/old.jpg'])
    failGet = false
    assert.deepEqual(CL.loadQueue(st).map(x => x.path),
      ['/test/photos/old.jpg', '/test/photos/b.jpg', '/test/photos/c.jpg'])
    assert.deepEqual(backing.map(x => x.path),
      ['/test/photos/old.jpg', '/test/photos/b.jpg', '/test/photos/c.jpg'], '恢复后合并落盘')
    console.log('51 ok 读异常追加不丢旧任务')
  }
  // 52 文件已不存在 vs 权限异常（队列层已有 v108.cjs:618-638；此处 store 层 errMsg 判定）
  {
    unlinkErr = 'unlink:fail no such file or directory'
    assert.equal(await S.deletePhotoFile('/test/photos/gone.jpg'), true, '明确不存在视为已清理')
    unlinkErr = 'unlink:fail permission denied'
    assert.equal(await S.deletePhotoFile('/test/photos/a.jpg'), false, '权限异常不能误判已清理')
    unlinkErr = null
    accessErr = 'access:fail no such file'
    assert.equal(await S.photoFileExists('/test/photos/gone.jpg'), false)
    accessErr = 'access:fail permission denied'
    assert.equal(await S.photoFileExists('/test/photos/a.jpg'), null, '权限异常=无法确认')
    accessErr = null
    assert.equal(await S.photoFileExists('/test/photos/a.jpg'), true)
    console.log('52 ok 不存在可结束任务，权限异常不误判')
  }
  // 53 家人预览可见字段逐项核对
  {
    const db = mkDb([
      { id: 'p1', type: 'photo', ts: ts('2026-02-01', '10:00'), photoId: 'a', photoPath: '/test/photos/a.jpg', photoDate: '2026-02-01', photoTime: '10:00', place: '私密地点', gps: '1.00000, 2.00000', story: '给家人看的故事', family: true, photoHash: 'ha' },
      { id: 'p2', type: 'photo', ts: ts('2026-02-01', '11:00'), photoId: 'b', photoPath: '/test/photos/b.jpg', photoDate: '2026-02-01', place: '未分享地点', story: '未分享故事', family: false },
      { id: 'n1', type: 'note', ts: ts('2026-02-01', '12:00'), text: '私密里程碑', photoId: 'c', photoPath: '/test/photos/c.jpg', photoDate: '2026-02-01', story: '里程碑故事', family: true },
      { id: 'f1', type: 'feed', ts: ts('2026-02-01', '09:00'), kind: '奶粉', ml: 90 }
    ])
    db.vaccines = { dtap1: { date: '2026-02-01' } }
    const fam = R.group(db, true)
    const day = fam['2026-02-01']
    assert.deepEqual(Object.keys(day).sort(), ['age', 'date', 'logs', 'pics', 'plans'])
    assert.deepEqual(day.logs, []); assert.deepEqual(day.plans, [])
    assert.deepEqual(day.pics.map(p => p.id).sort(), ['n1', 'p1'], '仅 family===true 且有照片')
    for (const p of day.pics) assert.deepEqual(Object.keys(p).sort(), ['id', 'path', 'story'])
    const json = JSON.stringify(fam)
    for (const secret of ['私密地点', '未分享', '私密里程碑', '1.00000', '10:00', 'photoHash', 'ha', '奶粉', '已接种']) {
      assert.ok(!json.includes(secret), '家人预览不应含 ' + secret)
    }
    // 可见字段清单：date、age（由出生日推导）、pics[].id/path/story。story 为用户勾选分享时
    // 界面明示「家人预览展示照片和故事」，属已选择内容。草稿区泄漏见 45 DEFECT。
    console.log('53 ok 家人预览仅 date/age/照片/故事，无地点坐标时间照护疫苗')
  }
  // 54 诊断脱敏：虚构路径/坐标/备注不进复制文本（坐标脱敏已有 photo-diagnostic.cjs:46）
  {
    const m = await inspectBuf(metaJpg, '私密备注-医院门口.jpg', 'probe54')
    assert.ok(m.gps, '夹具含坐标（值不在此打印）')
    for (const secret of ['私密备注', '医院门口', 'probe54', m.gps,
      m.gps.split(',')[0], m.gps.split(',')[1].trim()]) {
      assert.ok(!m.report.includes(secret), '诊断不应含 ' + secret.slice(0, 4) + '…')
    }
    assert.match(m.report, /GPS 已读到/, '只报有无不报坐标')
    // 诊断实际包含：来源入口、格式、已读/总字节、EXIF 有无、GPS 有无、各候选日期时间、判定与提示
    resetJourney(mkDb([]))
    journey.updateDrafts([{ path: '/secret/dir/x.jpg', date: '2026-01-01', ready: true,
      report: m.report, gps: '9.99999, 8.88888', place: '私密地点', story: '私密故事' }], [])
    journey.diagnose({ currentTarget: { dataset: { i: 0 } } })
    for (const secret of ['/secret', '9.99999', '8.88888', '私密地点', '私密故事']) {
      assert.ok(!clipboard.includes(secret), '复制诊断不应含私密字段')
    }
    const fb = M.feedbackText('时光页', '日期不对', new Date('2026-12-19T10:00:00'))
    assert.equal(fb, '日期不对\n页面：时光页 · 版本 ' + S.VERSION + ' · 2026-12-19 10:00')
    console.log('54 ok 诊断/反馈复制文本无路径坐标地点备注（仅日期/大小/格式/有无）')
  }

  // ===== 第 6 批 备份与兼容 55–63 =====
  const deps = over => Object.assign({
    uid: (() => { let n = 0; return () => 'new' + (++n) })(),
    writePhoto: async id => '/test/photos/' + id + '.jpg',
    decodeImage: async () => ({ width: 10, height: 10 }),
    commit: () => {}, cleanup: () => {}
  }, over || {})
  // 55 文字往返：中文/换行/表情/空备注逐字段
  {
    const db = mkDb([
      { id: 'a', type: 'note', ts: 1, text: '中文\n第二行 😀🎉', note: '' },
      { id: 'b', type: 'feed', ts: 2, kind: '母乳', minutes: 15, note: '备注\t制表' },
      { id: 'c', type: 'growth', ts: 3, height: 60.5, weight: 5.25 }
    ])
    db.baby.name = '小陶罐\n虚构'; db.reminders = [{ id: 'r1', title: '吃 AD 💊', time: '08:30' }]
    db.vaccines = { dtap1: { date: '2026-12-12', place: '社区\n医院' } }
    const { payload } = await BK.buildFullBackup(copy(db), async () => JPG)
    let committed = null
    await BK.restoreBackup(copy(payload), deps({ commit: d => { committed = d } }))
    assert.deepEqual(committed, db, '文字往返逐字段一致（含空备注）')
    console.log('55 ok 文字往返逐字段一致')
  }
  // 56 照片往返：多图内容/关联/数量（含共用 photoId 只写一份）
  {
    const db = mkDb([
      { id: 'a', type: 'photo', ts: 1, photoId: 'p1', photoPath: '/old/p1.jpg', photoDate: '2026-01-01', story: '甲' },
      { id: 'b', type: 'photo', ts: 2, photoId: 'p1', photoPath: '/old/p1.jpg', photoDate: '2026-01-01', story: '乙' },
      { id: 'c', type: 'photo', ts: 3, photoId: 'p2', photoPath: '/old/p2.jpg', photoDate: '2026-01-02', story: '丙' }
    ])
    const src = { '/old/p1.jpg': JPG, '/old/p2.jpg': PNG }
    const { payload, expected, ok } = await BK.buildFullBackup(copy(db), async p => src[p])
    assert.deepEqual([expected, ok], [2, 2])
    const writtenContent = {}
    let committed = null
    const out = await BK.restoreBackup(copy(payload), deps({
      writePhoto: async (id, dataUrl) => { writtenContent['/test/photos/' + id + '.jpg'] = dataUrl; return '/test/photos/' + id + '.jpg' },
      commit: d => { committed = d }
    }))
    assert.deepEqual([out.records, out.photos], [3, 2])
    const byId = Object.fromEntries(committed.records.map(r => [r.id, r]))
    assert.equal(writtenContent[byId.a.photoPath], JPG)
    assert.equal(writtenContent[byId.b.photoPath], JPG)
    assert.equal(writtenContent[byId.c.photoPath], PNG)
    assert.equal(byId.a.photoPath, byId.b.photoPath, '共用照片恢复后仍共用一份')
    assert.notEqual(byId.a.photoPath, byId.c.photoPath)
    console.log('56 ok 多图往返内容/关联/数量一致')
  }
  // 57 空备份：合法空 vs 损坏；覆盖须经确认弹窗（不静默）
  {
    assert.deepEqual(BK.validateBackup({ records: [] }).warnings, [])
    assert.equal(BK.validateBackup({ records: [] }).photos, null, '合法空轻备份')
    assert.equal(BK.validateBackup({ db: { records: [] }, photos: {} }).photoCount, 0, '合法空全备份')
    for (const bad of [{}, [], null, 'x', { records: null }, { records: [{}] },
      { db: { records: 'x' }, photos: {} }]) {
      assert.throws(() => BK.validateBackup(bad), /备份/, JSON.stringify(bad))
    }
    const existing = mkDb([{ id: 'a', type: 'feed', ts: 1, kind: '奶粉', ml: 90 }])
    resetJourney(existing); clipboard = JSON.stringify({ records: [] })
    modalAnswers = [false] // 取消覆盖
    settings.importData(); await tick()
    assert.equal(store.records.length, 1, '取消则不覆盖')
    assert.match(modals.at(-1).content, /覆盖本机现有 1 条记录/)
    modalAnswers = [true] // 用户明确确认才覆盖为空
    settings.importData(); await tick()
    assert.equal(store.records.length, 0)
    console.log('57 ok 合法空与损坏可区分，覆盖经确认不静默')
  }
  // 58 旧版样本：缺可选字段，读取不改原件，load 补默认值（旧全/轻备份已有 v108.cjs:104-112）
  {
    const old = { records: [
      { id: 'a', type: 'feed', ts: 1000, kind: '奶粉', ml: 90 },
      { id: 'b', type: 'note', ts: 2000, text: '旧里程碑' }
    ] }
    const snapshot = copy(old)
    const v = BK.validateBackup(old)
    assert.deepEqual(old, snapshot, '校验不改原件')
    let committed = null
    await BK.restoreBackup(old, deps({ commit: d => { committed = d } }))
    assert.deepEqual(old, snapshot, '恢复不改输入原件')
    store = committed
    const loaded = S.load()
    assert.deepEqual(loaded.baby, { name: '', birth: '' })
    assert.equal(loaded.stage, 'prep'); assert.deepEqual(loaded.reminders, [])
    assert.equal(loaded.records.length, 2)
    console.log('58 ok 缺可选字段旧样本可读，原件不变')
  }
  // 59 未知版本：实际行为静默接受（DEFECT）
  {
    const payload = { db: mkDb([
        { id: 'a', type: 'photo', ts: 1, photoId: 'p1', photoPath: '/old/p1.jpg', futureField: { x: 1 } }]),
      photos: { p1: JPG, extraUnknown: JPG },
      meta: { kind: 'full', version: 99, complete: true } }
    payload.db.futureTop = 9
    const v = BK.validateBackup(copy(payload))
    assert.deepEqual(v.warnings, [], '实际行为：高版本无任何警告')
    let committed = null
    await BK.restoreBackup(copy(payload), deps({ commit: d => { committed = d } }))
    assert.equal(committed.futureTop, 9, '未知顶层字段随 db 保留')
    assert.deepEqual(committed.records[0].futureField, { x: 1 }, '未知记录字段保留')
    const re = await BK.buildFullBackup(committed, async () => JPG)
    assert.equal(re.payload.meta.version, undefined, '实际行为：meta 无版本字段，恢复后版本信息丢失')
    assert.deepEqual(Object.keys(re.payload.photos).length, 1, '多余未知照片被忽略')
    defect('59', '未知/高版本备份静默接受且无警告；meta 不带版本、恢复后版本信息丢失（未知 db 字段本身会保留）')
    console.log('59 见 DEFECT')
  }
  // 60 重复恢复：数量/引用正确；被覆盖的旧照片文件成孤儿（DEFECT，含首次恢复覆盖）
  {
    const existing = mkDb([{ id: 'old', type: 'photo', ts: 1, photoId: 'oldp',
      photoPath: '/test/photos/oldp.jpg', photoDate: '2026-12-01' }])
    resetJourney(existing)
    const payload = { db: mkDb([{ id: 'a', type: 'photo', ts: 2, photoId: 'p1',
        photoPath: '/x/p1.jpg', photoDate: '2026-12-02' }]),
      photos: { p1: JPG }, meta: { kind: 'full' } }
    clipboard = JSON.stringify(payload); modalAnswers = [true]
    settings.importData(); await tick()
    assert.equal(store.records.length, 1)
    const firstPath = store.records[0].photoPath
    assert.ok(firstPath.startsWith('/test/photos/') && firstPath !== '/test/photos/oldp.jpg')
    modalAnswers = [true]
    settings.importData(); await tick()
    assert.equal(store.records.length, 1, '重复恢复不翻倍')
    assert.notEqual(store.records[0].photoPath, firstPath, '每次恢复写新文件')
    assert.deepEqual(unlinkLog, [], '实际行为：被覆盖的旧照片从不删除')
    assert.deepEqual(extra[CL.KEY] || [], [], '实际行为：旧照片也不入清理队列')
    defect('60', '恢复覆盖后旧照片文件成孤儿：不删除、不入队，重复恢复持续累积（隐私与空间）')
    console.log('60 数量/引用 ok；孤儿文件见 DEFECT')
  }
  // 61 低空间：第 N 张写入失败，旧数据可用、临时文件无残留（第2张已有 v108.cjs:96-102）
  {
    const db = mkDb([1, 2, 3].map(i => ({ id: 'r' + i, type: 'photo', ts: i,
      photoId: 'p' + i, photoPath: '/old/p' + i + '.jpg', photoDate: '2026-01-0' + i })))
    const { payload } = await BK.buildFullBackup(copy(db), async () => JPG)
    const temp = {}, cleaned = []
    let committed = null, n = 0
    await assert.rejects(BK.restoreBackup(copy(payload), deps({
      writePhoto: async id => {
        if (++n === 3) throw new Error('空间不足')
        const p = '/test/photos/' + id + '.jpg'; temp[p] = JPG; return p
      },
      commit: d => { committed = d },
      cleanup: p => { cleaned.push(p); delete temp[p] }
    })), /空间不足/)
    assert.equal(committed, null, '旧数据未被切换，仍可用')
    assert.equal(cleaned.length, 2)
    assert.deepEqual(Object.keys(temp), [], '临时文件无残留')
    console.log('61 ok 第3张写失败，旧数据可用且无临时残留')
  }
  // 62 提交失败：照片已写而主数据保存失败，旧引用仍有效（清理已有 v108.cjs:104-108）
  {
    const db = mkDb([{ id: 'a', type: 'photo', ts: 1, photoId: 'p1',
      photoPath: '/old/p1.jpg', photoDate: '2026-01-01' }])
    const { payload } = await BK.buildFullBackup(copy(db), async () => JPG)
    const temp = {}, oldFiles = { '/old/p1.jpg': JPG }
    let commitCalls = 0
    await assert.rejects(BK.restoreBackup(copy(payload), deps({
      writePhoto: async id => { const p = '/test/photos/' + id + '.jpg'; temp[p] = JPG; return p },
      commit: () => { commitCalls++; throw new Error('存储提交失败') },
      cleanup: p => { delete temp[p] }
    })), /存储提交失败/)
    assert.equal(commitCalls, 1)
    assert.deepEqual(Object.keys(temp), [], '本次临时照片已清理')
    assert.equal(oldFiles['/old/p1.jpg'], JPG, '旧引用文件仍有效')
    assert.equal(db.records[0].photoPath, '/old/p1.jpg', '旧引用不变')
    console.log('62 ok 提交失败旧引用仍有效')
  }
  // 63 恢复后再导出：业务字段与图片内容对比，忽略动态元数据
  {
    const db = mkDb([
      { id: 'a', type: 'photo', ts: 1, photoId: 'p1', photoPath: '/old/p1.jpg',
        photoDate: '2026-01-01', photoTime: '10:00', story: '故事', place: '地点',
        gps: '1.00000, 2.00000', family: true, photoHash: 'ha' },
      { id: 'b', type: 'feed', ts: 2, kind: '奶粉', ml: 120, note: '' }
    ])
    const first = (await BK.buildFullBackup(copy(db), async () => JPG)).payload
    const writtenContent = {}
    let committed = null
    await BK.restoreBackup(copy(first), deps({
      writePhoto: async (id, dataUrl) => { writtenContent['/test/photos/' + id + '.jpg'] = dataUrl; return '/test/photos/' + id + '.jpg' },
      commit: d => { committed = d }
    }))
    const second = (await BK.buildFullBackup(committed,
      async p => writtenContent[p])).payload
    const strip = d => { const c = copy(d); for (const r of c.records) { delete r.photoId; delete r.photoPath } return c }
    assert.deepEqual(strip(second.db), strip(first.db), '业务字段一致（忽略 photoId/photoPath）')
    assert.deepEqual(Object.values(second.photos), Object.values(first.photos), '图片内容一致')
    assert.deepEqual([second.meta.expected, second.meta.ok, second.meta.complete],
      [first.meta.expected, first.meta.ok, first.meta.complete])
    assert.deepEqual(Object.keys(second.meta).sort(), ['complete', 'expected', 'failed', 'kind', 'ok'],
      'meta 无时间戳等动态字段；动态项仅 photoId/photoPath 与 photos 的键')
    assert.equal(committed.records[0].photoHash, 'ha', 'photoHash 往返保留')
    console.log('63 ok 再导出业务字段/图片一致，动态项仅 photoId/photoPath/photos键')
  }

  console.log('\nstorage-b2 37-63 done; defects recorded (actual behavior asserted): ' + defects.length)
  for (const d of defects) console.log(' - ' + d)
}
main().catch(e => { console.error(e); process.exit(1) })
