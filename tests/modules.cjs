// 十模块专项（R-035~R-044）：虚构数据，纯逻辑 + 页面冒烟（模拟 wx）。
const assert = require("assert");
const fs = require("fs"), path = require("path");
const I = require("../miniprogram/utils/insights.js");
const ts = s => new Date(s).getTime();
const recs = [
  { id: "f1", type: "feed", ts: ts("2026-12-19T08:00:00"), kind: "奶粉", ml: 90 },
  { id: "f2", type: "feed", ts: ts("2026-12-20T08:00:00"), kind: "奶粉", ml: 120 },
  { id: "f3", type: "feed", ts: ts("2026-12-20T11:00:00"), kind: "母乳", minutes: 15 },
  { id: "d1", type: "diaper", ts: ts("2026-12-20T09:00:00"), kind: "混合" },
  { id: "d2", type: "diaper", ts: ts("2026-12-20T10:00:00"), kind: "尿" },
  { id: "s1", type: "sleep", ts: ts("2026-12-19T23:50:00"), startTs: ts("2026-12-19T23:50:00"), endTs: ts("2026-12-20T00:20:00"), minutes: 30 },
  { id: "s2", type: "sleep", ts: ts("2026-12-20T13:00:00"), minutes: 60 },
  { id: "g1", type: "growth", ts: ts("2026-12-01T10:00:00"), height: 55, weight: 4.2 },
  { id: "g2", type: "growth", ts: ts("2026-12-01T18:00:00"), height: 0, weight: 4.3 },
  { id: "g3", type: "growth", ts: ts("2026-12-20T10:00:00"), height: 57.5, weight: 5.0 },
  { id: "p1", type: "photo", ts: ts("2026-12-20T10:00:00"), photoPath: "/x/a.jpg", family: true, place: "某地", gps: "1,2", story: "私密" },
  { id: "p2", type: "photo", ts: ts("2026-12-20T11:00:00"), photoPath: "/x/b.jpg", family: false },
  { id: "n1", type: "note", ts: ts("2026-12-20T12:00:00"), text: "会笑了", family: true }
];
// 2 喂养预设与汇总
assert.deepStrictEqual(I.feedPresets({}), [60, 90, 120, 150]);
assert.deepStrictEqual(I.feedPresets({ feedPresets: [80, 80, -1, 200] }), [80, 200]);
let s = I.daySummary(recs, "2026-12-20", ts("2026-12-20T12:00:00"));
assert.strictEqual(s.feedMl, 120); assert.strictEqual(s.breastMin, 15);
assert.strictEqual(s.lastFeedAgoMin, 60); assert.strictEqual(s.feedIntervalMin, 180);
// 4 尿布混合只计一条
assert.strictEqual(s.diaperTotal, 2); assert.strictEqual(s.diaperCounts["混合"], 1);
// 3 睡眠跨午夜拆分 + 昼夜 + 旧分钟
assert.strictEqual(I.sleepMinutes(recs, "2026-12-19"), 10);
assert.strictEqual(I.sleepMinutes(recs, "2026-12-20"), 80);
const dn = I.sleepDayNight(recs, "2026-12-20");
assert.strictEqual(dn.dayMin, 60); assert.strictEqual(dn.nightMin, 20);
assert.strictEqual(I.sleepTrend(recs, "2026-12-20", 7).length, 7);
// 5 成长：空值不作零、同日多条、变化量
const gs = I.growthSeries(recs);
assert.strictEqual(gs.length, 3); assert.strictEqual(gs[1].height, null);
assert.strictEqual(gs[2].heightDelta, 2.5); assert.strictEqual(gs[1].weightDelta, 0.1);
// 6 时光：共享视图排除私密
const shared = I.monthGroups(recs, { sharedOnly: true });
assert.ok(shared[0].photos.every(r => r.family === true));
assert.strictEqual(I.monthGroups(recs, { milestoneOnly: true })[0].milestones.length, 1);
// 7 交接
const h = I.handover({ records: recs, sleepingStart: ts("2026-12-20T11:30:00") }, ts("2026-12-20T12:00:00"), [{ title: "吃AD", done: false }]);
assert.strictEqual(h.sleeping.durMin, 30); assert.strictEqual(h.todos.length, 1);
// 8 提醒分桶去重
const b = I.reminderBuckets([
  { key: "a", title: "逾期", date: "2026-12-19" }, { key: "a", title: "重复", date: "2026-12-19" },
  { key: "b", title: "今天", date: "2026-12-20" }, { key: "c", title: "将到", date: "2026-12-25" },
  { key: "d", title: "远", date: "2027-01-20" }, { key: "e", title: "已完成", date: "2026-12-20", done: true }
], "2026-12-20");
assert.strictEqual(b.overdue.length, 1); assert.strictEqual(b.today.length, 1); assert.strictEqual(b.upcoming.length, 1);
// 9 报告：缺记录与零区分、跨月区间
const rep = I.report(recs, "2026-12-01", "2026-12-20");
assert.strictEqual(rep.feedMl, 210); assert.strictEqual(rep.heightChange, 2.5);
const empty = I.report(recs, "2026-11-01", "2026-11-30");
assert.strictEqual(empty.hasFeed, false); assert.strictEqual(empty.feedMl, 0);
assert.deepStrictEqual(I.reportRange("month", "2026-02-10"), ["2026-02-01", "2026-02-28"]);
assert.deepStrictEqual(I.reportRange("week", "2026-12-20"), ["2026-12-14", "2026-12-20"]);
// 10 纪念：仅家人可见且不带地点/坐标/故事
const kp = I.keepsakePhotos(recs);
assert.strictEqual(kp.length, 1); assert.ok(!("place" in kp[0]) && !("gps" in kp[0]) && !("story" in kp[0]));
assert.strictEqual(I.ageMonths("2026-10-12", "2026-12-20"), 2);
// 页面冒烟：模拟 wx/Page，记录页奶量确认只记一次、尿布撤回、历史日禁实时
let storage = { "baby-record-v1": { baby: { name: "陶陶", birth: "2026-10-12" }, stage: "born", records: recs.slice() } };
global.wx = { getStorageSync: k => storage[k], setStorageSync: (k, v) => { storage[k] = v; },
  getFileSystemManager: () => ({ mkdirSync() {}, unlink(o) { o.success(); }, access(o) { o.success(); } }),
  env: { USER_DATA_PATH: "/mock" }, showToast() {}, navigateTo() {}, navigateBack() {}, setNavigationBarTitle() {} };
let pageDef = null; global.Page = d => { pageDef = d; };
global.getApp = () => ({});
require("../miniprogram/pages/timeline/timeline.js");
const page = Object.assign({}, pageDef, { data: JSON.parse(JSON.stringify(pageDef.data)),
  setData(patch) { Object.assign(this.data, patch); } });
page.onShow();
const before = storage["baby-record-v1"].records.length;
page.chooseFeed({ currentTarget: { dataset: { ml: 90 } } });
page.confirmFeed(); page.confirmFeed(); // 连点确认只记一次（pending 已清）
assert.strictEqual(storage["baby-record-v1"].records.length, before + 1);
page.chooseDiaper({ currentTarget: { dataset: { kind: "便" } } });
page.cancelDiaper(); page.confirmDiaper();
assert.strictEqual(storage["baby-record-v1"].records.length, before + 1);
page.pickDay({ detail: { value: "2026-12-19" } });
page.toggleSleep({ currentTarget: { dataset: { action: "start" } } });
assert.ok(!storage["baby-record-v1"].sleepingStart, "历史日禁实时计时");
page.chooseFeed({ currentTarget: { dataset: { ml: 60 } } }); page.confirmFeed();
const backfill = storage["baby-record-v1"].records[storage["baby-record-v1"].records.length - 1];
assert.strictEqual(I.dayStr(backfill.ts), "2026-12-19", "补录写回原日");
// 新页面文件与 app.json 注册
const app = JSON.parse(fs.readFileSync(path.join(__dirname, "../miniprogram/app.json"), "utf8"));
for (const pg of ["pages/moments/moments", "pages/care/care"]) {
  assert.ok(app.pages.includes(pg), pg + " 已注册");
  for (const ext of [".js", ".wxml", ".json", ".wxss"])
    assert.ok(fs.existsSync(path.join(__dirname, "../miniprogram", pg + ext)), pg + ext);
}
console.log("modules ok: 十模块逻辑 + 记录页冒烟通过");
