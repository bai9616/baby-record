// R-045-T01 永久回归（隔离虚构样本）：拍摄日期龄/阶段、生成里程碑、同日去重、
// 导入统计、家人严格授权。基线 3c90815 复现：同日照片倒序、logs 与成长列表重复、
// 体检两次、无已满月龄/阶段、无里程碑生成（见交接记录）。
const assert = require("node:assert/strict");
const T = require("../miniprogram/utils/photoTimeline.js");
const ts = (d, t) => new Date(d + "T" + (t || "12:00") + ":00").getTime();
const title = r => r.text || r.type;
const fmtTime = x => { const d = new Date(x); return String(d.getHours()).padStart(2, "0") + ":" + String(d.getMinutes()).padStart(2, "0"); };
const opts = extra => Object.assign({ today: "2026-12-22", title, fmtTime,
  vaccineNames: { hepb2: "乙肝②" }, checkupNames: { c1: "满月体检" } }, extra || {});

// 出生当日第 1 天、已满月龄、阶段
let info = T.ageInfo("2026-10-12", "2026-10-12");
assert.equal(info.days, 1); assert.equal(info.fullMonths, 0); assert.equal(info.stageLabel, "出生");
info = T.ageInfo("2026-11-12", "2026-10-12");
assert.equal(info.days, 32); assert.equal(info.fullMonths, 1); assert.equal(info.stageLabel, "婴儿期");
assert.equal(T.ageInfo("2026-11-11", "2026-10-12").fullMonths, 0, "满月前一天未满 1 个月");
// 月底：1月31日生，2月28日满 1 个月（钳制口径），2月27日未满
assert.equal(T.addMonths("2026-01-31", 1), "2026-02-28");
assert.equal(T.fullMonths("2026-01-31", "2026-02-28"), 1);
assert.equal(T.fullMonths("2026-01-31", "2026-02-27"), 0);
assert.equal(T.fullMonths("2026-01-31", "2026-03-30"), 1);
assert.equal(T.fullMonths("2026-01-31", "2026-03-31"), 2);
// 闰日：2024-02-29 生，2025-02-28 满 12 个月（周岁），2024-03-29 满 1 个月
assert.equal(T.addMonths("2024-02-29", 12), "2025-02-28");
assert.equal(T.fullMonths("2024-02-29", "2025-02-28"), 12);
assert.equal(T.fullMonths("2024-02-29", "2024-03-29"), 1);
assert.equal(T.ageInfo("2024-03-01", "2024-02-28").days, 3, "闰年跨日天数");
// 阶段边界：周岁当天婴儿期、次日幼儿期；3岁当天幼儿期、次日学龄前；出生前
assert.equal(T.stageOf("2027-10-12", "2026-10-12"), 3);
assert.equal(T.stageOf("2027-10-13", "2026-10-12"), 4);
assert.equal(T.stageOf("2029-10-12", "2026-10-12"), 4);
assert.equal(T.stageOf("2029-10-13", "2026-10-12"), 5);
assert.equal(T.stageOf("2026-10-11", "2026-10-12"), 1);
assert.equal(T.stageOf("2025-01-01", "2026-10-12"), 0);
// 无生日不编造月龄/天数
info = T.ageInfo("2026-11-12", "");
assert.equal(info.days, null); assert.equal(info.fullMonths, null); assert.equal(info.label, "");
assert.equal(T.draftLabel("2026-11-12", "2026-10-12"), "婴儿期 · 出生第 32 天 · 已满 1 个月");

// 里程碑生成：出生/满月/周岁按生日，体检/接种只取实际，旧里程碑保留，不猜测
const db = { baby: { birth: "2025-10-12" }, due: "", records: [
  { id: "old1", type: "note", milestone: true, ts: ts("2026-01-05"), text: "第一次翻身（已记录）", family: true },
  { id: "old2", type: "note", milestone: true, ts: ts("2026-02-01"), text: "私密里程碑", family: false },
  { id: "old3", type: "note", milestone: true, ts: ts("2026-02-02"), text: "无标记里程碑" },
  { id: "e1", type: "exam", ts: ts("2025-11-12", "11:00"), text: "满月体检正常" }
], vaccines: { hepb2: { date: "2025-11-12" } }, customVaccines: [{ id: "x1", name: "虚构苗", plan: "2026-12-01", date: "" }],
  checkupsDone: { c1: { date: "2025-11-12" } }, vaccinePlan: { ids: ["hepb2"], dates: {} } };
let ms = T.milestones(db, opts());
const byKind = k => ms.filter(m => m.kind === k);
assert.equal(byKind("birth")[0].date, "2025-10-12");
assert.equal(byKind("fullMonth")[0].date, "2025-11-12");
assert.equal(byKind("firstYear")[0].date, "2026-10-12");
assert.equal(byKind("exam").length, 1, "独立体检与儿保节点同日只生成一次");
assert.equal(byKind("vaccine").length, 1, "只有实际接种，计划不算");
assert.equal(byKind("old").length, 3, "旧里程碑保留");
assert.ok(!ms.some(m => /抓握|独坐|爬行/.test(m.title)), "未记录事件不猜测");
// 未来满月/周岁不提前生成；无生日不生成生日类
ms = T.milestones({ baby: { birth: "2026-12-01" }, records: [] }, opts());
assert.deepEqual(ms.map(m => m.kind), ["birth"]);
assert.deepEqual(T.milestones({ baby: {}, records: [] }, opts()), []);
// 家人面：仅明确授权旧里程碑，生成项（体检/接种/生日推导）不带出，字符串 true 不算
const famDb = JSON.parse(JSON.stringify(db));
famDb.records.push({ id: "old4", type: "note", milestone: true, ts: ts("2026-03-01"), text: "字符串授权", family: "true" });
ms = T.milestones(famDb, opts({ family: true }));
assert.deepEqual(ms.map(m => m.recordId), ["old1"], "家人仅严格 family===true 旧里程碑");

// 同日组装去重 + 照片升序 + 乱序批量
const db2 = { baby: { birth: "2026-10-12" }, due: "", records: [
  { id: "p2", type: "photo", ts: ts("2026-11-12", "15:00"), photoDate: "2026-11-12", photoTime: "15:00", photoPath: "/x/p2.jpg", family: true },
  { id: "p1", type: "photo", ts: ts("2026-11-12", "09:00"), photoDate: "2026-11-12", photoTime: "09:00", photoPath: "/x/p1.jpg", family: false },
  { id: "n1", type: "note", ts: ts("2026-11-12", "10:00"), text: "满月日记", family: true },
  { id: "np1", type: "photo", parentId: "n1", ts: ts("2026-11-12", "10:01"), photoDate: "2026-11-12", photoTime: "10:01", photoPath: "/x/np1.jpg", family: true },
  { id: "e1", type: "exam", ts: ts("2026-11-12", "11:00"), text: "满月体检正常" },
  { id: "g1", type: "growth", ts: ts("2026-11-12", "11:05"), height: 55, weight: 4.5 },
  { id: "f1", type: "feed", ts: ts("2026-11-12", "08:00"), kind: "奶粉", ml: 120, text: "奶粉 120 ml" }
], vaccines: { hepb2: { date: "2026-11-12" } }, customVaccines: [],
  checkupsDone: { c1: { date: "2026-11-12" } }, vaccinePlan: { ids: ["hepb2"], dates: {} } };
let g = T.dayGroups(db2, opts())["2026-11-12"];
assert.deepEqual(g.pics.map(p => p.id), ["p1", "p2"], "同日按拍摄时间升序，日记子照片不重复进照片墙");
assert.deepEqual(g.logs, ["08:00  奶粉 120 ml"], "日记/测量/体检/已接种不进 logs（各有唯一展示位）");
assert.deepEqual(g.milestones.map(m => m.kind).sort(), ["exam", "fullMonth", "vaccine"]);
assert.equal(g.age, "出生第 32 天 · 已满 1 个月");
// 家人面混合权限：私密照片不出，授权照片出；日记授权时子照片不重复；体检/接种不出
g = T.dayGroups(db2, opts({ family: true }))["2026-11-12"];
assert.deepEqual(g.pics.map(p => p.id), ["p2"], "家人仅授权照片且不与日记缩略图重复");
assert.deepEqual(g.logs, []); assert.deepEqual(g.milestones.map(m => m.kind), ["fullMonth"].filter(() => false));
assert.ok(!JSON.stringify(g).includes("体检") && !JSON.stringify(g).includes("已接种"), "家人不带体检/接种");
// 日记私密但照片明确授权：家人面照片仍展示（授权针对照片本身）
const db3 = JSON.parse(JSON.stringify(db2));
db3.records.find(r => r.id === "n1").family = false;
g = T.dayGroups(db3, opts({ family: true }))["2026-11-12"];
assert.deepEqual(g.pics.map(p => p.id), ["np1", "p2"], "父日记私密时授权子照片仍展示且升序");
// 改日期重排：照片改到另一天后原日消失、新日按时间插入
const db4 = JSON.parse(JSON.stringify(db2));
const moved = db4.records.find(r => r.id === "p1");
moved.photoDate = "2026-11-13"; moved.ts = ts("2026-11-13", "09:00");
const groups4 = T.dayGroups(db4, opts());
assert.deepEqual(groups4["2026-11-12"].pics.map(p => p.id), ["p2"]);
assert.deepEqual(groups4["2026-11-13"].pics.map(p => p.id), ["p1"]);
// 计划只进 plans（未来），已接种不进 plans
const db5 = { baby: { birth: "2026-10-12" }, records: [], vaccines: {}, customVaccines: [],
  checkupsDone: {}, vaccinePlan: { ids: ["hepb2"], dates: {} } };
g = T.dayGroups(db5, opts({ events: [{ name: "乙肝②", date: "2026-12-25", done: false, kind: "vaccine" },
  { name: "已打苗", date: "2026-12-20", done: true, kind: "vaccine" }] }))["2026-12-25"];
assert.deepEqual(g.plans, ["乙肝②"]);

// 日期排序与分页（>30 天翻页、重启重算一致）
const dates = T.orderDates(["2026-12-20", "2026-12-22", "2026-12-25", "2026-12-21", "2026-12-24"], "2026-12-22");
assert.deepEqual(dates, ["2026-12-22", "2026-12-25", "2026-12-24", "2026-12-21", "2026-12-20"]);
const many = Array.from({ length: 45 }, (_, i) => T.addDays("2026-12-22", -i));
let win = T.pageWindow(T.orderDates(many, "2026-12-22"), 30);
assert.equal(win.dates.length, 30); assert.equal(win.more, true);
win = T.pageWindow(T.orderDates(many, "2026-12-22"), 60);
assert.equal(win.dates.length, 45); assert.equal(win.more, false);

// 导入统计只数真正提交成功（部分失败/待核对不计天数）
const summary = T.importSummary([{ date: "2026-11-12" }, { date: "2026-11-12" }, { date: "2026-10-12" }]);
assert.equal(summary.count, 3); assert.equal(summary.days, 2); assert.equal(summary.latestDate, "2026-11-12");
assert.deepEqual(T.importSummary([]), { count: 0, dates: [], days: 0, latestDate: "" });

// 页面接线：时光页同日去重/里程碑/草稿年龄标签/跨阶段导入回看/部分失败统计
let store, toasts = [];
const copy = x => x === undefined ? undefined : JSON.parse(JSON.stringify(x));
global.wx = {
  getStorageSync: k => copy(k === "baby-record-v1" ? store : undefined),
  setStorageSync: (k, x) => { if (k === "baby-record-v1") store = copy(x); },
  removeStorageSync() {}, hideShareMenu() {}, hideTabBar() {}, showTabBar() {},
  getFileSystemManager: () => ({ mkdirSync() {}, unlink(o) { o.success && o.success(); },
    copyFile(o) { o.success && o.success(); }, access(o) { o.success && o.success(); } }),
  env: { USER_DATA_PATH: "/test" },
  showToast: o => toasts.push(o.title), showModal: o => o.success && o.success({ confirm: true }),
  pageScrollTo() {}, previewImage() {}, showLoading() {}, hideLoading() {},
  navigateTo() {}, switchTab() {}, setClipboardData(o) { o.success && o.success(); },
  createSelectorQuery: () => ({ select: () => ({ node: () => ({ exec: cb => cb([{ node: {
    createImage: () => { const img = {}; Object.defineProperty(img, "src", { set() { img.width = 10; img.height = 10; img.onload && img.onload(); } }); return img; },
    getContext: () => ({ fillRect() {}, drawImage() {} }) } }]) }) }) }),
  canvasToTempFilePath: o => o.success({ tempFilePath: "/tmp/canvas.jpg" })
};
global.getApp = () => ({});
let page;
global.Page = p => { page = p; p.data = copy(p.data);
  p.setData = function (o) { for (const [k, v] of Object.entries(o)) {
    const m = k.match(/^(\w+)\[(\d+)\]\.(\w+)$/); if (m) this.data[m[1]][+m[2]][m[3]] = v; else this.data[k] = v; } }; };
function freshJourney() { delete require.cache[require.resolve("../miniprogram/pages/journey/journey.js")];
  require("../miniprogram/pages/journey/journey.js"); return page; }

async function main() {
  store = { baby: { name: "虚构宝宝", birth: "2026-10-12" }, stage: "born", stop: 3, due: "", lmp: "",
    records: copy(db2.records), vaccines: { hepb2: { date: "2026-11-12" } },
    customVaccines: [], checkupsDone: { c1: { date: "2026-11-12" } },
    vaccinePlan: { ids: ["hepb2"], dates: {} }, reminders: [], reminderDone: {} };
  let jp = freshJourney();
  jp.data.family = false; jp.data.stop = 3; jp.data.current = 3; jp.data.limit = 30; jp.data.selectedDay = "";
  jp.draw();
  const card = jp.data.cards.find(c => c.date === "2026-11-12");
  assert.ok(card, "满月日卡片存在");
  assert.deepEqual(card.pics.map(p => p.id), ["p1", "p2"]);
  assert.deepEqual(card.logs, ["08:00  奶粉 120 ml"]);
  assert.ok(card.milestones.some(m => m.kind === "fullMonth"), "满月里程碑生成展示");
  assert.ok(!jp.data.growthList.some(r => r.id === "e1"), "体检只在里程碑展示一次，不与成长列表重复");
  assert.ok(jp.data.growthList.some(r => r.id === "n1") && jp.data.growthList.some(r => r.id === "g1"), "日记/测量保留成长列表");
  assert.equal(store.records.length, db2.records.length, "生成里程碑不写库");
  // 家人预览：无体检/接种/私密照片
  jp.data.family = true; jp.draw();
  const famCard = jp.data.cards.find(c => c.date === "2026-11-12");
  assert.deepEqual(famCard.pics.map(p => p.id), ["p2"]);
  assert.ok(!JSON.stringify(jp.data.cards).includes("已接种"), "家人卡片不带接种");
  assert.ok(!JSON.stringify(jp.data.growthList).includes("体检"), "家人成长列表不带体检");
  jp.data.family = false;
  // 草稿年龄标签随日期预填/改日期更新；元数据缺失草稿不静默用导入日
  jp.updateDrafts([{ path: "/tmp/a.jpg", date: "2026-11-12", time: "09:00", ready: true, label: "EXIF 拍摄时间" },
    { path: "/tmp/b.jpg", date: "", time: "", ready: false, label: "未识别日期" }], []);
  assert.equal(jp.data.drafts[0].ageLabel, "婴儿期 · 出生第 32 天 · 已满 1 个月");
  assert.equal(jp.data.drafts[1].ageLabel, "");
  assert.equal(jp.data.pendingCount, 1, "缺失元数据待核对，不自动归档");
  // 跨阶段导入：当前浏览婴儿期，导入出生日照片后回看出生日、当前阶段不变
  toasts = [];
  jp.updateDrafts([{ path: "/tmp/birth.jpg", date: "2026-10-12", time: "08:30", ready: true,
    hash: "hash-birth", rawTime: "2026:10:12 08:30:00", tzOffset: "+08:00", place: "", gps: "", keep: false, shared: false, story: "" }], []);
  await jp.save();
  assert.equal(jp.data.selectedDay, "2026-10-12", "导入后回看拍摄日");
  assert.equal(jp.data.current, 3, "不改宝宝当前阶段");
  assert.ok(store.records.some(r => r.type === "photo" && r.photoDate === "2026-10-12"), "按拍摄日归档");
  assert.ok(toasts.some(t => t.includes("已归入 1 天")), "成功提示只统计提交成功: " + toasts.join("/"));
  // 部分失败：并发编辑冲突的那张不计入成功天数，草稿保留可重试
  const target = store.records.find(r => r.id === "p1");
  const base = JSON.stringify(["ts", "photoDate", "photoTime", "place", "gps", "family", "story"].map(k => target[k] ?? null));
  target.story = "并发修改"; // 模拟保存期间他人改动（基线指纹不一致）
  toasts = [];
  jp.updateDrafts([
    { id: "p1", path: target.photoPath, date: "2026-11-13", time: "09:00", place: "", gps: "", keep: false, shared: false, story: "", base },
    { path: "/tmp/ok.jpg", date: "2026-11-14", time: "10:00", ready: true, hash: "hash-ok",
      rawTime: "", tzOffset: "", place: "", gps: "", keep: false, shared: false, story: "" }], []);
  await jp.save();
  assert.ok(toasts.some(t => t.includes("已保存 1 张") && t.includes("1 张保存失败")), "部分失败如实统计: " + toasts.join("/"));
  assert.equal(jp.data.drafts.length, 1, "失败草稿保留重试");
  assert.equal(store.records.find(r => r.id === "p1").photoDate, "2026-11-12", "冲突不覆盖并发修改");
  console.log("r045-photo-timeline ok");
}
main().catch(e => { console.error(e); process.exitCode = 1; });
