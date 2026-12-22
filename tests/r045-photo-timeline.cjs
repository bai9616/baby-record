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

// 复审整改（0a53292 退回）：家人模型不带年龄/推导阶段；去重按实际展示集合；
// 仅日记日期成组可达，私密日记日期不进家人面
g = T.dayGroups(db2, opts({ family: true }))["2026-11-12"];
assert.equal(g.age, "", "家人卡片不带年龄（可反推生日）");
assert.equal(g.ageInfo, null, "家人模型不带年龄/阶段推导字段");
assert.ok(!/出生第|已满|婴儿期|2026-10-12/.test(JSON.stringify(g)), "家人组不泄漏生日推导信息");
g = T.dayGroups(db2, opts({ shownParentIds: [] }))["2026-11-12"];
assert.deepEqual(g.pics.map(p => p.id), ["p1", "np1", "p2"],
  "父日记未实际展示（分页外/跨阶段/选日外）时子照片进照片墙，不漏显");
g = T.dayGroups(db2, opts({ shownParentIds: ["n1"] }))["2026-11-12"];
assert.deepEqual(g.pics.map(p => p.id), ["p1", "p2"], "父日记已展示时子照片只在缩略图出现一次");
const db6 = { baby: { birth: "2026-10-12" }, due: "", records: [
  { id: "dOnly", type: "note", ts: ts("2026-11-20", "10:00"), text: "仅日记的一天", family: true },
  { id: "dPriv", type: "note", ts: ts("2026-11-21", "10:00"), text: "私密日记XYZ", family: false }
], vaccines: {}, customVaccines: [], checkupsDone: {}, vaccinePlan: null };
assert.ok(T.dayGroups(db6, opts())["2026-11-20"], "仅日记日期本人成组可达");
assert.ok(T.dayGroups(db6, opts())["2026-11-21"], "私密日记日期本人成组");
const famGroups6 = T.dayGroups(db6, opts({ family: true }));
assert.ok(famGroups6["2026-11-20"], "授权日记日期家人成组");
assert.ok(!famGroups6["2026-11-21"], "私密日记日期不进家人面（不泄漏日期存在）");
assert.ok(!JSON.stringify(famGroups6).includes("私密日记XYZ"), "家人不带私密日记内容");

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

  // ---- 复审整改三项（0a53292 退回，先复现后修复）----
  const countPhoto = (jp2, id) =>
    jp2.data.cards.flatMap(c => c.pics.map(p => p.id)).filter(x => x === id).length +
    jp2.data.growthList.flatMap(r => (r.photos || []).map(p => p.id)).filter(x => x === id).length +
    ((jp2.data.selDetail || {}).pics || []).map(p => p.id).filter(x => x === id).length;
  const baseStore = records => ({ baby: { name: "虚构宝宝", birth: "2026-10-12" }, stage: "born", stop: 3,
    due: "", lmp: "", records, vaccines: {}, customVaccines: [], checkupsDone: {},
    vaccinePlan: { ids: [], dates: {} }, reminders: [], reminderDone: {} });

  // 1) P1 分页漏显：31 天授权日记，最早日记挂授权照片（Codex 探针原样）
  const recs31 = [];
  for (let i = 0; i < 31; i++) {
    const d = T.addDays("2026-11-01", i);
    recs31.push({ id: "d" + i, type: "note", ts: ts(d, "10:00"), text: "日记" + i, family: true });
  }
  recs31.push({ id: "early", type: "photo", parentId: "d0", ts: ts("2026-11-01", "10:01"),
    photoDate: "2026-11-01", photoTime: "10:01", photoPath: "/x/early.jpg", family: true });
  recs31.push({ id: "earlyPriv", type: "photo", parentId: "d0", ts: ts("2026-11-01", "10:02"),
    photoDate: "2026-11-01", photoTime: "10:02", photoPath: "/x/earlyPriv.jpg", family: false });
  store = baseStore(copy(recs31));
  jp = freshJourney();
  jp.data.family = false; jp.data.stop = 3; jp.data.current = 3; jp.data.limit = 60; jp.data.selectedDay = "";
  jp.draw();
  assert.equal(jp.data.growthList.length, 31, "limit=60 成长记录 31 条可达（原固定 30 条漏显）");
  assert.equal(countPhoto(jp, "early"), 1, "最早照片恰好展示一次");
  assert.equal(countPhoto(jp, "earlyPriv"), 1, "本人可见私密照片一次");
  jp.data.limit = 30; jp.draw();
  assert.equal(jp.data.growthList.length, 30);
  assert.equal(jp.data.more, true, "成长记录还有下一页时 more=true（原 more=false 无入口）");
  jp.older();
  assert.equal(jp.data.growthList.length, 31, "翻页后成长记录齐全");
  assert.equal(countPhoto(jp, "early"), 1, "翻页后最早照片可达且不重复");
  // 家人面同探针：31 条、最早授权照片可达、私密照片不误放、无年龄
  jp.switchRole();
  assert.equal(jp.data.family, true);
  jp.data.limit = 60; jp.draw();
  assert.equal(jp.data.growthList.length, 31, "家人 limit=60 成长记录 31 条");
  assert.equal(countPhoto(jp, "early"), 1, "家人最早授权照片可达一次");
  assert.equal(countPhoto(jp, "earlyPriv"), 0, "家人不误放私密照片");
  assert.ok(!/出生第|已满/.test(JSON.stringify(jp.data.cards)), "家人卡片无年龄");
  jp.switchRole();

  // 跨日期改图：日记 11-12、照片改到 11-13；选 11-13 照片在详情，全部视图只出现一次
  store = baseStore([
    { id: "nd", type: "note", ts: ts("2026-11-12", "10:00"), text: "跨日日记", family: true },
    { id: "xp", type: "photo", parentId: "nd", ts: ts("2026-11-13", "09:00"),
      photoDate: "2026-11-13", photoTime: "09:00", photoPath: "/x/xp.jpg", family: true }]);
  jp = freshJourney();
  jp.data.family = false; jp.data.stop = 3; jp.data.current = 3; jp.data.limit = 30; jp.data.selectedDay = "";
  jp.draw();
  assert.equal(countPhoto(jp, "xp"), 1, "跨日期照片全部视图恰好一次");
  jp.data.selectedDay = "2026-11-13"; jp.draw();
  assert.ok(jp.data.selDetail.pics.some(p => p.id === "xp"), "选照片所在日详情可达（父日记不在选日列表）");
  assert.equal(countPhoto(jp, "xp"), 1, "选日视图不重复");
  // 跨阶段：照片在出生日、父日记在婴儿期；浏览出生站照片进卡片，浏览婴儿期只在缩略图
  store = baseStore([
    { id: "nd2", type: "note", ts: ts("2026-11-12", "10:00"), text: "婴儿期日记", family: true },
    { id: "bp", type: "photo", parentId: "nd2", ts: ts("2026-10-12", "09:00"),
      photoDate: "2026-10-12", photoTime: "09:00", photoPath: "/x/bp.jpg", family: true }]);
  jp = freshJourney();
  jp.data.family = false; jp.data.current = 3; jp.data.limit = 30; jp.data.selectedDay = "";
  jp.data.stop = 2; jp.draw();
  assert.ok(jp.data.cards.some(c => c.date === "2026-10-12" && c.pics.some(p => p.id === "bp")),
    "跨阶段：父日记不在本站列表时照片进本站卡片");
  jp.data.stop = 3; jp.draw();
  assert.ok(jp.data.cards.some(c => c.date === "2026-10-12" && c.pics.some(p => p.id === "bp")),
    "跨阶段照片在拍摄日（出生日）卡片展示（婴儿期范围含出生日）");
  assert.ok(!jp.data.growthList.some(r => (r.photos || []).some(p => p.id === "bp")),
    "跨阶段照片不挂婴儿期父日记缩略图（二次复审 P1 归属口径）");
  assert.equal(countPhoto(jp, "bp"), 1, "跨阶段照片恰好一次");
  // 仅日记日期：卡片可达、选日详情与成长列表一致
  store = baseStore(copy(db6.records));
  jp = freshJourney();
  jp.data.family = false; jp.data.stop = 3; jp.data.current = 3; jp.data.limit = 30; jp.data.selectedDay = "";
  jp.draw();
  assert.ok(jp.data.cards.some(c => c.date === "2026-11-20"), "仅日记日期卡片可达");
  jp.data.selectedDay = "2026-11-20"; jp.draw();
  assert.ok(jp.data.growthList.some(r => r.id === "dOnly"), "选仅日记日成长列表含该日记");

  // 2) P1 家人隐私 + 3) P2 选日重复（沿用 db2）
  store = baseStore(copy(db2.records));
  store.vaccines = { hepb2: { date: "2026-11-12" } };
  store.checkupsDone = { c1: { date: "2026-11-12" } };
  store.vaccinePlan = { ids: ["hepb2"], dates: {} };
  store.records.push({ id: "privD", type: "note", ts: ts("2026-11-20", "10:00"), text: "私密日记XYZ", family: false },
    { id: "privP", type: "photo", parentId: "privD", ts: ts("2026-11-20", "10:01"),
      photoDate: "2026-11-20", photoTime: "10:01", photoPath: "/x/privP.jpg", family: false });
  jp = freshJourney();
  jp.data.family = false; jp.data.stop = 3; jp.data.current = 3; jp.data.limit = 30;
  jp.data.selectedDay = "2026-11-12"; jp.draw();
  assert.ok(jp.data.selDetail.age.includes("出生第 32 天"), "本人选日详情含年龄");
  // P2：选日与全部互斥，照片/里程碑/日志只显示一次
  assert.equal(jp.data.cards.length, 0, "选日视图不渲染全部卡片（原 p1 双处重复）");
  assert.equal(jp.data.more, false, "选日视图无分页按钮");
  assert.equal(countPhoto(jp, "p1"), 1, "p1 只显示一次");
  assert.equal(countPhoto(jp, "np1"), 1, "日记子照片只显示一次");
  assert.equal(jp.data.selDetail.milestones.filter(m => m.kind === "fullMonth").length, 1, "里程碑只显示一次");
  assert.deepEqual(jp.data.selDetail.logs, ["08:00  奶粉 120 ml"], "日志只显示一次");
  jp.clearDay();
  assert.ok(jp.data.cards.length > 0, "回到全部恢复卡片分页");
  assert.equal(countPhoto(jp, "p1"), 1, "回到全部 p1 仍只一次");
  jp.data.limit = 1; jp.draw();
  assert.equal(jp.data.more, true, "全部视图小 limit 时 more=true");
  jp.data.selectedDay = "2026-11-12"; jp.draw();
  assert.equal(jp.data.more, false, "选日视图 more=false");
  assert.ok(jp.data.growthList.some(r => r.id === "n1") && jp.data.growthList.some(r => r.id === "g1"),
    "选日成长记录不被全部视图 limit 截断");
  jp.data.limit = 30;
  // P1：选日后进家人预览，年龄/选日详情/私密日期全清理
  jp.switchRole();
  assert.equal(jp.data.selectedDay, "", "切换家人清理选日");
  assert.equal(jp.data.selDetail, null, "切换家人清理选日详情");
  const famView = JSON.stringify({ cards: jp.data.cards, growthList: jp.data.growthList,
    selDetail: jp.data.selDetail, stageName: jp.data.stageName, birth: jp.data.birth });
  assert.ok(!/出生第|已满|婴儿期|2026-10-12|私密日记XYZ|2026-11-20|privP/.test(famView),
    "家人模型无年龄/推导阶段/生日/私密日期残留: " + famView.slice(0, 200));
  // 无共享内容私密日期：本人选该日后切家人，同样不残留
  jp.switchRole();
  jp.data.selectedDay = "2026-11-20"; jp.draw();
  assert.ok(jp.data.growthList.some(r => r.id === "privD"), "本人可选私密日查看");
  jp.switchRole();
  assert.equal(jp.data.selDetail, null);
  assert.ok(!JSON.stringify(jp.data.cards).includes("2026-11-20"), "私密日期家人卡片不残留");
  assert.ok(!JSON.stringify(jp.data.growthList).includes("私密日记XYZ"), "私密日记家人列表不残留");
  // 退出家人本人正常查看
  jp.switchRole();
  jp.data.selectedDay = "2026-11-12"; jp.draw();
  assert.ok(jp.data.selDetail.age.includes("出生第 32 天"), "退出家人本人年龄正常");
  assert.equal(countPhoto(jp, "p1"), 1);
  // WXML 静态：全部卡片与分页按钮在选日时不渲染
  const wxml = require("node:fs").readFileSync(__dirname + "/../miniprogram/pages/journey/journey.wxml", "utf8");
  assert.ok(/class="tl" wx:if="\{\{!selectedDay\}\}"/.test(wxml) || /wx:if="\{\{!selectedDay\}\}"[^>]*class="tl"/.test(wxml),
    "WXML 全部卡片选日时不渲染");
  assert.ok(/class="plain more" wx:if="\{\{more && !selectedDay\}\}"/.test(wxml), "WXML 分页按钮选日时不渲染");
  // ---- 二次复审新增 P1（7b928cf 退回）：跨日子照片归属不随翻页改变 ----
  // Codex 探针原样：11月1日10时起每小时一条共61条授权日记，最早 n0 关联
  // 已授权照片，photoDate 与 ts 均为 11月4日10时。
  const recs61 = [];
  for (let i = 0; i < 61; i++) {
    recs61.push({ id: "n" + i, type: "note", ts: ts("2026-11-01", "10:00") + i * 3600000,
      text: "日记" + i, family: true });
  }
  recs61.push({ id: "xp61", type: "photo", parentId: "n0", ts: ts("2026-11-04", "10:00"),
    photoDate: "2026-11-04", photoTime: "10:00", photoPath: "/x/xp61.jpg", family: true });
  recs61.push({ id: "xp61Priv", type: "photo", parentId: "n0", ts: ts("2026-11-04", "11:00"),
    photoDate: "2026-11-04", photoTime: "11:00", photoPath: "/x/xp61Priv.jpg", family: false });
  const photoDayOf = (jp2, id) => {
    const card = jp2.data.cards.find(c => c.pics.some(p => p.id === id));
    if (card) return card.date;
    if (((jp2.data.selDetail || {}).pics || []).some(p => p.id === id)) return jp2.data.selectedDay;
    const owner = jp2.data.growthList.find(r => (r.photos || []).some(p => p.id === id));
    return owner ? owner.day : null;
  };
  for (const fam of [false, true]) {
    store = baseStore(copy(recs61));
    jp = freshJourney();
    jp.data.family = fam; jp.data.stop = 3; jp.data.current = 3; jp.data.selectedDay = "";
    for (const limit of [30, 60, 90]) {
      jp.data.limit = limit; jp.draw();
      assert.equal(photoDayOf(jp, "xp61"), "2026-11-04",
        (fam ? "家人" : "本人") + " limit=" + limit + " 跨日照片始终在拍摄日卡片（原 limit=90 漂到父日记日）");
      assert.equal(countPhoto(jp, "xp61"), 1, "跨日照片恰好一次 limit=" + limit);
      assert.ok(!jp.data.growthList.some(r => (r.photos || []).some(p => p.id === "xp61")),
        "跨日照片不进父日记缩略图 limit=" + limit);
      assert.equal(countPhoto(jp, "xp61Priv"), fam ? 0 : 1, "私密跨日照片家人不误放 limit=" + limit);
      if (!fam) assert.equal(photoDayOf(jp, "xp61Priv"), "2026-11-04", "本人私密跨日照片在拍摄日");
    }
  }
  // 选父日记原日（11-01）：跨日照片不在该日详情/缩略图；选拍摄日（11-04）：在详情一次
  store = baseStore(copy(recs61));
  jp = freshJourney();
  jp.data.family = false; jp.data.stop = 3; jp.data.current = 3; jp.data.limit = 90;
  jp.data.selectedDay = "2026-11-01"; jp.draw();
  assert.equal(countPhoto(jp, "xp61"), 0, "选父日记日不带出跨日照片");
  jp.data.selectedDay = "2026-11-04"; jp.draw();
  assert.ok(jp.data.selDetail.pics.some(p => p.id === "xp61"), "选拍摄日详情含跨日照片");
  assert.equal(countPhoto(jp, "xp61"), 1, "选拍摄日恰好一次");
  // 跨阶段归属：父日记婴儿期、照片出生日——出生站卡片一次，婴儿期不出现（见上 bp）
  // 改日期后重启：照片改到 11-05，重新挂载页面后归属随新拍摄日、旧日消失、仍一次
  store = baseStore(copy(recs61));
  const moved61 = store.records.find(r => r.id === "xp61");
  moved61.photoDate = "2026-11-05"; moved61.ts = ts("2026-11-05", "10:00");
  jp = freshJourney(); // 重启重算
  jp.data.family = false; jp.data.stop = 3; jp.data.current = 3; jp.data.limit = 90; jp.data.selectedDay = "";
  jp.draw();
  assert.equal(photoDayOf(jp, "xp61"), "2026-11-05", "改日期重启后按新拍摄日归档");
  assert.equal(countPhoto(jp, "xp61"), 1, "改日期重启后恰好一次");
  assert.ok(!jp.data.cards.some(c => c.date === "2026-11-04" && c.pics.some(p => p.id === "xp61")),
    "改日期后旧拍摄日不再展示");
  // 模块层：父已展示也不抑制跨日照片；同日仍去重（原断言保留）
  const g61 = T.dayGroups(baseStore(copy(recs61)), opts({ shownParentIds: ["n0"] }));
  assert.deepEqual(g61["2026-11-04"].pics.map(p => p.id), ["xp61", "xp61Priv"],
    "模块层父已展示时跨日照片仍进拍摄日照片墙");
  console.log("r045-photo-timeline ok");
}
main().catch(e => { console.error(e); process.exitCode = 1; });
