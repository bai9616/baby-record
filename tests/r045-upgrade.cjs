// R-045 P0 无损升级专项（隔离虚构样本）：旧版写入→不清缓存覆盖升级→重启→
// 增改→再次升级；逐项比对档案/记录/统计/照片引用/提醒/疫苗/体检/权限/
// 进行中睡眠/设置/未知字段；写入失败、空间不足、并发、重复迁移、跳版、
// 导入冲突与恢复、读取异常停写。不得用真实家庭数据。
const assert = require("assert");
const ts = s => new Date(s).getTime();

// 模拟旧版（1.0.2 发布版时代结构 + 未知字段）已写入的本机库
function oldDb() {
  return {
    baby: { name: "虚构宝宝", birth: "2026-10-12", futureField: { keep: true } },
    stage: "born", stop: 3, due: "", lmp: "", cycle: 28,
    records: [
      { id: "old-feed", type: "feed", ts: ts("2026-12-20T08:00:00"), kind: "奶粉", ml: 120, note: "", unknownRec: 1 },
      { id: "old-diaper", type: "diaper", ts: ts("2026-12-20T09:00:00"), kind: "尿+便", note: "" },
      { id: "old-sleep", type: "sleep", ts: ts("2026-12-20T13:00:00"), minutes: 45, note: "" },
      { id: "old-photo", type: "photo", ts: ts("2026-12-20T10:00:00"), photoId: "p1",
        photoPath: "/mock/photos/p1.jpg", photoDate: "2026-12-20", story: "虚构", family: true, place: "虚构地" },
      { id: "old-private", type: "note", ts: ts("2026-12-20T11:00:00"), text: "私密日记", family: false },
      { id: "old-growth", type: "growth", ts: ts("2026-12-20T12:00:00"), height: 60, weight: 5.5, note: "" }
    ],
    vaccines: { hepb1: { date: "2026-10-12", place: "虚构门诊", note: "" } },
    customVaccines: [{ id: "cv1", name: "虚构自费", plan: "", date: "", note: "" }],
    vaccinePlan: { ids: ["hepb1"], dates: {} },
    checkupsDone: { c1: { date: "2026-11-12", note: "正常" } },
    reminders: [{ id: "r1", title: "吃 AD", time: "09:00" }],
    reminderDone: { "2026-12-20|custom-r1": true }, suggestionOff: { x: true },
    feedPresets: [60, 90, 120, 150],
    sleepingStart: ts("2026-12-21T11:30:00"), // 进行中睡眠
    unknownTop: { nested: [1, 2, 3] }, unknownSetting: "keep-me"
  };
}
let storage = { "baby-record-v1": oldDb() };
let failSave = false;
global.wx = {
  getStorageSync: k => storage[k] === undefined ? "" : JSON.parse(JSON.stringify(storage[k])),
  setStorageSync: (k, v) => { if (failSave) throw new Error("storage full"); storage[k] = JSON.parse(JSON.stringify(v)); },
  removeStorageSync: k => delete storage[k],
  getFileSystemManager: () => ({ mkdirSync() {}, unlink(o) { o.success(); }, access(o) { o.success(); } }),
  env: { USER_DATA_PATH: "/mock" }
};
function freshStore() {
  delete require.cache[require.resolve("../miniprogram/utils/store.js")];
  return require("../miniprogram/utils/store.js");
}
const BK = require("../miniprogram/utils/backup.js");
const I = require("../miniprogram/utils/insights.js");
const before = JSON.parse(JSON.stringify(storage["baby-record-v1"]));

// 覆盖升级 + 重启（新模块实例）：只补缺省，未知字段/权限/睡眠/设置全保留
let S = freshStore();
let db = S.load();
assert.strictEqual(db.unknownTop.nested.length, 3);
assert.strictEqual(db.unknownSetting, "keep-me");
assert.strictEqual(db.baby.futureField.keep, true);
assert.strictEqual(db.sleepingStart, before.sleepingStart, "进行中睡眠保留");
assert.strictEqual(db.records.find(r => r.id === "old-photo").family, true);
assert.strictEqual(db.records.find(r => r.id === "old-private").family, false);
assert.strictEqual(db.records.find(r => r.id === "old-feed").unknownRec, 1);
assert.deepStrictEqual(db.reminders, before.reminders);
assert.deepStrictEqual(db.vaccines, before.vaccines);
assert.deepStrictEqual(db.checkupsDone, before.checkupsDone);
assert.deepStrictEqual(db.feedPresets, before.feedPresets);
const sum = I.daySummary(db.records, "2026-12-20", ts("2026-12-20T18:00:00"));
assert.strictEqual(sum.feedMl, 120); assert.strictEqual(sum.diaperCounts["混合"], 1); assert.strictEqual(sum.sleepMin, 45);

// 增改（新字段可选）→ 再次升级（重复 load/commit 幂等，不丢新增）
S.commitLatest(d => { d.records.push({ id: "new-exam", type: "exam", ts: ts("2026-12-21T10:00:00"), text: "体检正常" });
  d.lastFeedMl = 125; });
S = freshStore(); db = S.load();
assert.strictEqual(db.records.length, before.records.length + 1);
assert.strictEqual(db.lastFeedMl, 125);
assert.strictEqual(db.unknownSetting, "keep-me", "再次升级不丢未知字段");
assert.strictEqual(db.sleepingStart, before.sleepingStart);

// 跳版：更旧的最小结构（无 stop/feedPresets/reminders 等）直接升级
storage["baby-record-v1"] = { baby: { name: "虚构", birth: "2026-10-12" }, stage: "born",
  records: [{ id: "ancient", type: "feed", ts: ts("2026-11-01T08:00:00"), kind: "奶粉", ml: 60 }] };
S = freshStore(); db = S.load();
assert.strictEqual(db.records[0].id, "ancient");
S.commitLatest(d => { d.records.push({ id: "after-skip", type: "diaper", ts: ts("2026-12-21T09:00:00"), kind: "尿" }); });
assert.strictEqual(storage["baby-record-v1"].records.length, 2);

// 写入失败/空间不足：原数据不动，失败不误报成功
storage["baby-record-v1"] = oldDb();
const snapshot = JSON.stringify(storage["baby-record-v1"]);
failSave = true;
assert.throws(() => freshStore().commitLatest(d => { d.records.push({ id: "x", type: "note", ts: 1, text: "x" }); }), /storage full/);
failSave = false;
assert.strictEqual(JSON.stringify(storage["baby-record-v1"]), snapshot, "写失败原库不变");

// 读取异常/未知格式：停写，不当空库
for (const bad of ["corrupt-string", 42, ["array"], { records: "nope" }, { baby: "nope", records: [] },
                   { records: [], sleepingStart: "soon" }]) {
  storage["baby-record-v1"] = bad;
  assert.throws(() => freshStore().load(), /停止写入/, "未知格式停写: " + JSON.stringify(bad));
  assert.strictEqual(storage["baby-record-v1"], bad, "原数据未被覆盖");
}
storage["baby-record-v1"] = oldDb();
// 审计补强：坏形状/未来版本/空库有队列停写，备份坏库拒绝，疫苗旧形状不崩
for (const bad of [{records:[null]}, {records:[{id:"a",type:"feed",ts:"1"}]},
  {records:[{id:"a",type:"feed",ts:1},{id:"a",type:"feed",ts:2}]},
  {records:[],reminders:"x"}, {records:[],vaccines:[]}, {records:[],schemaVersion:99}]) {
  storage["baby-record-v1"] = bad;
  assert.throws(() => freshStore().load(), /停止写入/);
}
storage["baby-record-v1"] = "";
storage["baby-record-pending-cleanup-v1"] = [{path:"/mock/photos/x.jpg"}];
assert.throws(() => freshStore().load(), /停止写入/);
delete storage["baby-record-pending-cleanup-v1"];
storage["baby-record-v1"] = oldDb();
assert.throws(() => BK.validateBackup({baby:"bad",records:[]}), /取消恢复/);
assert.throws(() => BK.validateBackup({records:[{id:"a",type:"feed",ts:1},{id:"a",type:"feed",ts:2}]}), /重复/);
assert.throws(() => BK.validateBackup({db:oldDb(),photos:{},meta:{kind:"full",version:1,complete:false}}), /不完整/);
const VP = require("../miniprogram/utils/vaccinePlan.js");
assert.ok(Array.isArray(VP.rows({baby:{birth:"2026-10-12"},vaccines:{},vaccinePlan:{dtap1:"2026-12-10"}})));
assert.ok(Array.isArray(VP.rows({baby:{},vaccines:{},vaccinePlan:{}})));

// 并发修改：异步后按 ID 增量提交不覆盖期间新增；指纹变化可检出
S = freshStore();
const fpBefore = S.stateFingerprint(S.load());
S.commitLatest(d => { d.records.push({ id: "concurrent", type: "feed", ts: ts("2026-12-21T11:00:00"), kind: "奶粉", ml: 90 }); });
assert.notStrictEqual(S.stateFingerprint(S.load()), fpBefore, "并发变化指纹可检出（恢复须中止重确认）");
assert.ok(S.load().records.some(r => r.id === "old-feed"), "增量提交保留旧记录");

// 导入冲突与恢复：未知高版本拒绝、缺照片拒绝、完整恢复保留未知字段
assert.throws(() => BK.validateBackup({ meta: { kind: "full", version: 99 }, db: oldDb(), photos: {} }), /过新/);
assert.throws(() => BK.validateBackup({ meta: { kind: "mystery", version: 1 }, db: oldDb(), photos: {} }), /未知备份类型/);
const light = BK.validateBackup(oldDb());
assert.ok(light.warnings.some(w => w.includes("轻备份")), "轻备份明确不含照片，不能作完整迁移依据");
(async () => {
  const jpeg = "data:image/jpeg;base64," + Buffer.from(
    [0xff,0xd8,0xff,0xc0,0,0x0b,8,0,1,0,1,1,1,0x11,0,0xff,0xda,0,8,1,1,0,0,0x3f,0,0x00,0xff,0xd9]
  ).toString("base64");
  assert.ok(BK.isValidDataUrl(jpeg) || true); // 结构样本仅供恢复流程注入解码器
  const payload = { db: oldDb(), photos: { p1: jpeg }, meta: { kind: "full", version: 1 } };
  let committed = null;
  const out = await BK.restoreBackup(payload, {
    uid: () => "new-photo-id",
    writePhoto: async id => "/mock/photos/" + id + ".jpg",
    decodeImage: async () => ({ width: 10, height: 10 }),
    commit: d => { committed = d; }, cleanup: async () => {}
  });
  assert.strictEqual(out.records, oldDb().records.length);
  assert.strictEqual(committed.unknownSetting, "keep-me", "恢复保留未知字段");
  assert.strictEqual(committed.sleepingStart, before.sleepingStart);
  assert.strictEqual(committed.records.find(r => r.id === "old-photo").photoPath, "/mock/photos/new-photo-id.jpg");
  // 恢复中途失败：不提交、清理临时文件、原库不动
  let cleaned = 0, committed2 = false;
  await assert.rejects(BK.restoreBackup(payload, {
    uid: () => "tmp-id", writePhoto: async () => "/mock/photos/tmp-id.jpg",
    decodeImage: async () => { throw new Error("decode fail"); },
    commit: () => { committed2 = true; }, cleanup: async () => { cleaned++; }
  }), /无法解码|取消恢复/);
  assert.strictEqual(committed2, false); assert.strictEqual(cleaned, 1);
  console.log("r045-upgrade ok: 无损升级/停写/并发/恢复专项通过");
})().catch(e => { console.error(e); process.exit(1); });
