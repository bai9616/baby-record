// 86 虚构数据工厂 + 87 固定时钟（仅测试工具，全部虚构数据）
const copy = x => x && JSON.parse(JSON.stringify(x))
function emptyDb() {
  return { baby: { name: '虚构宝宝', birth: '2026-10-12' }, stage: 'born', stop: 3,
    records: [], vaccines: {}, customVaccines: [], checkupsDone: {},
    reminders: [], reminderDone: {}, suggestionOff: {}, sleepingStart: null }
}
function crossYearDb() {
  const db = emptyDb(); db.baby.birth = '2025-12-31'
  const ts = (d, t) => new Date(d + 'T' + t + ':00').getTime()
  db.records = [
    { id: 'f1', type: 'feed', kind: '奶粉', ml: 90, ts: ts('2025-12-31', '23:30') },
    { id: 's1', type: 'sleep', ts: ts('2025-12-31', '23:40'), startTs: ts('2025-12-31', '23:40'), endTs: ts('2026-01-01', '00:10'), minutes: 30 },
    { id: 'f2', type: 'feed', kind: '奶粉', ml: 120, ts: ts('2026-01-01', '00:30') }]
  return db
}
function longTextDb() {
  const db = emptyDb()
  db.records = [{ id: 'n1', type: 'note', ts: Date.parse('2026-12-01T10:00:00'),
    text: '虚构长故事'.repeat(60) + ' 😀12345678901234567890' }]
  db.reminders = [{ id: 'r1', title: '虚构提醒'.repeat(30), time: '09:00' }]
  return db
}
function manyPhotosDb(n) {
  const db = emptyDb()
  for (let i = 0; i < n; i++) db.records.push({ id: 'p' + i, type: 'photo',
    ts: Date.parse('2026-12-01T10:00:00') + i * 6e4, photoId: 'ph' + i,
    photoPath: '/test/photos/ph' + i + '.jpg', photoDate: '2026-12-01', story: '虚构照片' + i })
  return db
}
function manyRecordsDb(n) {
  const db = emptyDb(); const base = Date.parse('2026-01-01T08:00:00')
  for (let i = 0; i < n; i++) db.records.push({ id: 'r' + i, type: i % 2 ? 'diaper' : 'feed',
    kind: i % 2 ? '尿' : '奶粉', ml: 90, ts: base + i * 36e5 })
  return db
}
// 87 固定时钟：只冻结无参 new Date()/Date.now()，带参构造与 parse 不变；结束恢复
function withFakeClock(iso, fn) {
  const RealDate = Date; const fixed = new RealDate(iso).getTime()
  class FakeDate extends RealDate {
    constructor(...a) { super(...(a.length ? a : [fixed])) }
    static now() { return fixed }
  }
  global.Date = FakeDate
  try { return fn() } finally { global.Date = RealDate }
}
module.exports = { copy, emptyDb, crossYearDb, longTextDb, manyPhotosDb, manyRecordsDb, withFakeClock }
if (require.main === module) {
  const assert = require('node:assert/strict')
  assert.equal(emptyDb().records.length, 0)
  assert.equal(crossYearDb().records.length, 3)
  assert.ok(longTextDb().records[0].text.length > 300)
  assert.equal(manyPhotosDb(5).records.length, 5)
  assert.equal(withFakeClock('2026-12-19T10:00:00', () => new Date().getHours()), 10)
  console.log('factory ok（86 虚构数据工厂/87 固定时钟自检）')
}
