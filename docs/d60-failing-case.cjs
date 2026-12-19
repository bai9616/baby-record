// D-60 失败用例（验收期望，当前必然失败）：重复恢复后被覆盖的旧照片文件
// 应入待清理队列或被删除，不得成孤儿残留。
// 本文件不在 tests/ 下，不进 regression 自动发现；方案实施后应将其断言
// 并入 tests/storage-b2.cjs 60 并删除本文件。运行：node docs/d60-failing-case.cjs
// 方案见 docs/D-60-恢复孤儿文件清理方案.md。虚构数据，隔离模拟 wx。
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const copy = x => x && JSON.parse(JSON.stringify(x))
const JPG = 'data:image/jpeg;base64,' +
  fs.readFileSync(path.join(__dirname, '..', 'tests', 'metadata.jpg')).toString('base64')
let store, extra = {}, clipboard = '', unlinkLog = [], modalAnswers = []
global.wx = {
  getStorageSync: k => copy(k === 'baby-record-v1' ? store : extra[k]),
  setStorageSync: (k, x) => { if (k === 'baby-record-v1') store = copy(x); else extra[k] = copy(x) },
  removeStorageSync(k) { delete extra[k] },
  clearStorageSync() { store = undefined; extra = {} },
  getStorageInfoSync: () => ({ keys: ['baby-record-v1', ...Object.keys(extra)] }),
  getFileSystemManager: () => ({
    mkdirSync() {},
    unlink(o) { unlinkLog.push(o.filePath); o.success() },
    access(o) { o.success() },
    writeFile(o) { o.success() },
    readFile(o) { o.fail({ errMsg: 'no such file' }) }
  }),
  env: { USER_DATA_PATH: '/test' },
  showToast() {}, showLoading() {}, hideLoading() {},
  showModal: o => o.success && o.success({ confirm: modalAnswers.length ? modalAnswers.shift() : true }),
  setClipboardData: o => o.success && o.success(),
  getClipboardData: o => o.success({ data: clipboard }),
  getImageInfo: o => o.success({ width: 10, height: 10 }),
  hideTabBar() {}, showTabBar() {}, hideShareMenu() {}, pageScrollTo() {},
  navigateTo() {}, navigateBack() {}, reLaunch() {}, previewImage() {}
}
global.getApp = () => ({})
let page
global.Page = p => { page = p; p.data = copy(p.data); p.setData = function (o) { Object.assign(this.data, o) } }
const CL = require('../miniprogram/utils/cleanup')
require('../miniprogram/pages/settings/settings.js')
const settings = page
const tick = () => new Promise(r => setTimeout(r, 15))
const mkDb = records => ({ baby: { name: '虚构', birth: '2026-10-12' }, stage: 'born', stop: 3,
  records, vaccines: {}, customVaccines: [], checkupsDone: {}, reminders: [],
  reminderDone: {}, suggestionOff: {}, folic: {}, checklist: {} })

async function main() {
  store = mkDb([{ id: 'old', type: 'photo', ts: 1, photoId: 'oldp',
    photoPath: '/test/photos/oldp.jpg', photoDate: '2026-12-01' }])
  const payload = { db: mkDb([{ id: 'a', type: 'photo', ts: 2, photoId: 'p1',
      photoPath: '/x/p1.jpg', photoDate: '2026-12-02' }]),
    photos: { p1: JPG }, meta: { kind: 'full', version: 1 } }
  clipboard = JSON.stringify(payload); modalAnswers = [true]
  settings.importData(); await tick()
  assert.equal(store.records.length, 1)
  const firstPath = store.records[0].photoPath
  modalAnswers = [true]
  settings.importData(); await tick()
  assert.equal(store.records.length, 1, '重复恢复不翻倍')
  const currentPath = store.records[0].photoPath
  const queued = (extra[CL.KEY] || []).map(x => x.path || x)
  const handled = p => unlinkLog.includes(p) || queued.includes(p)
  // 验收期望（当前失败）：两次被覆盖的旧文件都应已删除或入待清理队列
  assert.ok(handled('/test/photos/oldp.jpg'),
    'D-60 首次恢复覆盖的旧照片应入清理队列或被删除，实际成孤儿残留')
  assert.ok(handled(firstPath),
    'D-60 重复恢复覆盖的旧照片应入清理队列或被删除，实际成孤儿残留')
  assert.ok(!handled(currentPath), '当前引用的照片不得入队/删除')
  console.log('D-60 验收通过（方案已实施时应走到这里）')
}
main().catch(e => { console.error('D-60 KNOWN-FAIL: ' + e.message); process.exit(1) })
