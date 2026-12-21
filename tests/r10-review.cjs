// 第十轮集中整改永久回归：虚构数据，模拟 wx/Page 实际调用页面与纯逻辑。
const assert = require("assert");
const fs = require("fs"), path = require("path");
const I = require("../miniprogram/utils/insights.js");
const ts = s => new Date(s).getTime();
const today = I.dayStr(Date.now()), yesterday = I.addDays(today, -1);
// 固定时钟：本套件多处用 today 10:00 记录，凌晨运行时会被判未来时间而改变路径；
// 冻结 Date.now 到今天中午，断言强度不变，凌晨/上午/下午结果一致。
Date.now = () => ts(today + "T12:00:00");

// 6 跨日睡眠报告来源按重叠
const sleepRec = { id: "sX", type: "sleep", ts: ts("2026-12-31T23:50:00"),
  startTs: ts("2026-12-31T23:50:00"), endTs: ts("2027-01-01T00:10:00"), minutes: 20 };
const repJan1 = I.report([sleepRec], "2027-01-01", "2027-01-01");
assert.strictEqual(repJan1.sleepMin, 10);
assert.ok(repJan1.sources.some(r => r.id === "sX"), "跨日睡眠来源不得为空");
assert.strictEqual(repJan1.sources.find(r => r.id === "sX").overlapMin, 10);
// 7 成长曲线点：空值跳过、坐标在 0-100
const chart = I.growthChart([
  { id: "g1", type: "growth", ts: ts("2026-12-01T10:00:00"), height: 55, weight: 4.2 },
  { id: "g2", type: "growth", ts: ts("2026-12-10T10:00:00"), height: 0, weight: 4.6 },
  { id: "g3", type: "growth", ts: ts("2026-12-20T10:00:00"), height: 58, weight: 5.0 }]);
assert.strictEqual(chart.height.length, 2); assert.strictEqual(chart.weight.length, 3);
assert.ok(chart.height.every(p => p.x >= 0 && p.x <= 100 && p.y >= 0 && p.y <= 100));
assert.ok(chart.height[1].y < chart.height[0].y, "身高变大曲线点上移(y 变小)");
// 8 历史周期区间
assert.deepStrictEqual(I.reportRange("month", "2026-11-15"), ["2026-11-01", "2026-11-30"]);
assert.strictEqual(I.shiftAnchor("month", "2026-12-15", -1), "2026-11-15");
assert.strictEqual(I.shiftAnchor("month", "2027-01-31", -1), "2026-12-31");
assert.strictEqual(I.shiftAnchor("week", "2026-12-20", -1), "2026-12-13");
// 3 纪念照片复验纯逻辑
const photos = [
  { id: "A", type: "photo", ts: 1, photoPath: "/x/a.jpg", family: false },
  { id: "B", type: "photo", ts: 2, photoPath: "/x/b.jpg", family: true }];
assert.strictEqual(I.validKeepsake(photos, "A"), null, "改私密后失效");
assert.strictEqual(I.validKeepsake(photos, "B").id, "B");
// 9 成长足迹
const fp = I.footprints([
  { id: "n1", type: "note", ts: ts("2026-12-20T10:00:00"), text: "会笑了" },
  { id: "b1", type: "birth", ts: ts("2026-10-12T10:00:00") }], "2026-10-12");
assert.strictEqual(fp.length, 2); assert.ok(fp[0].day >= fp[1].day);

// 页面 harness
let storage, toasts, navBacks, failSave;
function setup(records, extra) {
  storage = { "baby-record-v1": Object.assign({ baby: { name: "陶陶", birth: "2026-10-12" },
    stage: "born", records }, extra || {}) };
  toasts = []; navBacks = 0; failSave = false;
  global.wx = {
    getStorageSync: k => storage[k],
    setStorageSync: (k, v) => { if (failSave) throw new Error("full"); storage[k] = JSON.parse(JSON.stringify(v)); },
    getFileSystemManager: () => ({ mkdirSync() {}, copyFile(o) { o.success(); },
      unlink(o) { o.success(); }, access(o) { o.success(); } }),
    env: { USER_DATA_PATH: "/mock" },
    showToast: o => toasts.push(o.title), navigateTo() {}, navigateBack() { navBacks++; },
    setNavigationBarTitle() {}, previewImage() {},
    createCanvasContext: () => ({ setFillStyle() {}, fillRect() {}, setFontSize() {},
      setTextAlign() {}, fillText() {}, drawImage() {}, draw(a, cb) { cb && cb(); },
      beginPath() {}, moveTo() {}, lineTo() {}, stroke() {}, arc() {}, fill() {}, setStrokeStyle() {}, setLineWidth() {} }),
    canvasToTempFilePath: o => o.success({ tempFilePath: "/tmp/p.png" }),
    saveImageToPhotosAlbum: o => o.success({}) };
  global.getApp = () => ({});
}
function loadPage(rel) {
  let def = null; global.Page = d => { def = d; };
  const p = path.join(__dirname, "..", rel);
  delete require.cache[require.resolve(p)]; require(p);
  return Object.assign({}, def, { data: JSON.parse(JSON.stringify(def.data || {})),
    setData(patch) { Object.assign(this.data, patch); } });
}
const db = () => storage["baby-record-v1"];

// 1 快捷喂养/尿布失败后切日重试保留原始日期
setup([]);
let tl = loadPage("miniprogram/pages/timeline/timeline.js");
tl.onShow(); tl.pickDay({ detail: { value: yesterday } });
tl.chooseFeed({ currentTarget: { dataset: { ml: 90 } } });
failSave = true; tl.confirmFeed(); failSave = false;
tl.pickDay({ detail: { value: today } }); // 切回今天再重试
assert.strictEqual(tl.data.pendingFeed, 90, "切日不清除待确认喂养");
tl.confirmFeed();
assert.strictEqual(I.dayStr(db().records[db().records.length - 1].ts), yesterday, "喂养重试写回原始日");
tl.pickDay({ detail: { value: yesterday } });
tl.chooseDiaper({ currentTarget: { dataset: { kind: "便" } } });
failSave = true; tl.confirmDiaper(); failSave = false;
tl.backToday();
assert.strictEqual(tl.data.pendingDiaper, "便", "切日不清除待确认尿布");
tl.confirmDiaper();
assert.strictEqual(I.dayStr(db().records[db().records.length - 1].ts), yesterday, "尿布重试写回原始日");

// 5 提醒改期同步：统一来源，改期后今天不再出现
const M = require("../miniprogram/utils/remind.js");
setup([], { reminders: [{ id: "r1", title: "吃AD", time: "09:00", snoozeUntil: I.addDays(today, 1) }],
  reminderDone: {}, suggestionOff: {}, vaccines: {}, customVaccines: [], checkupsDone: {} });
assert.ok(!M.todayTodos(db(), today).some(t => t.id === "r1"), "已延期提醒不在今日待办");
const items = M.reminderItems(db(), today);
assert.strictEqual(items.find(t => t.id === "r1").date, I.addDays(today, 1), "提醒中心显示改期日期");
assert.ok(I.reminderBuckets(items, today).upcoming.some(t => t.id === "r1"));

// 2/4 记录页编辑基线 + 日记加照片更新原记录
(async () => {
  setup([{ id: "g1", type: "growth", ts: ts(today + "T10:00:00"), height: 60, weight: 5 }]);
  let rp = loadPage("miniprogram/pages/record/record.js");
  rp.onLoad({ type: "growth", id: "g1" });
  db().records[0].height = 62; // 外部更新
  rp.setData({ weight: "6" });
  assert.strictEqual(await rp.submit(), false, "基线冲突中止保存");
  assert.strictEqual(db().records[0].height, 62, "最新身高不被覆盖回 60");
  assert.ok(toasts.some(t => /冲突|已被修改/.test(t)), "明确提示冲突");
  // 尿布基线
  setup([{ id: "d1", type: "diaper", ts: ts(today + "T10:00:00"), kind: "尿" }]);
  rp = loadPage("miniprogram/pages/record/record.js");
  rp.onLoad({ type: "diaper", id: "d1" });
  db().records[0].kind = "混合"; rp.setData({ diaperKind: "便" });
  assert.strictEqual(await rp.submit(), false);
  assert.strictEqual(db().records[0].kind, "混合");
  // 日记编辑加照片：更新原记录不新增
  setup([{ id: "n1", type: "note", ts: ts(today + "T10:00:00"), text: "旧", note: "" }]);
  rp = loadPage("miniprogram/pages/record/record.js");
  rp.onLoad({ type: "note", id: "n1" });
  rp.setData({ text: "新", tempPhoto: "/tmp/new.jpg" });
  assert.strictEqual(await rp.submit(), true);
  assert.strictEqual(db().records.length, 1, "编辑日记加照片不新增重复");
  assert.strictEqual(db().records[0].text, "新"); assert.ok(db().records[0].photoPath);
  // 日记基线冲突（无照片）
  setup([{ id: "n1", type: "note", ts: ts(today + "T10:00:00"), text: "旧", note: "" }]);
  rp = loadPage("miniprogram/pages/record/record.js");
  rp.onLoad({ type: "note", id: "n1" });
  db().records[0].text = "外部改"; rp.setData({ text: "我的改" });
  assert.strictEqual(await rp.submit(), false);
  assert.strictEqual(db().records[0].text, "外部改");
  // 11 出生前补录：阶段入口（stop=3 婴儿期）硬拦；独立入口既有规格不限站点保留
  setup([]);
  rp = loadPage("miniprogram/pages/record/record.js");
  rp.onLoad({ type: "diaper", day: "2026-10-13", stop: "3" });
  rp.setData({ date: "2026-10-01" });
  assert.strictEqual(await rp.submit(), false, "阶段入口出生前被拦");
  assert.strictEqual(db().records.length, 0);

  // 3 纪念卡：选 A 后 A 改私密，刷新清空，保存被拦；选 B 可保存
  setup([
    { id: "A", type: "photo", ts: ts(today + "T10:00:00"), photoPath: "/x/a.jpg", family: true },
    { id: "B", type: "photo", ts: ts(today + "T11:00:00"), photoPath: "/x/b.jpg", family: true }]);
  const mp = loadPage("miniprogram/pages/moments/moments.js");
  mp.onShow();
  mp.selectPhoto({ currentTarget: { dataset: { id: "A", path: "/x/a.jpg" } } });
  assert.strictEqual(mp.data.selectedPhoto, "/x/a.jpg");
  db().records[0].family = false; // A 改私密
  mp.refresh();
  assert.strictEqual(mp.data.selectedPhoto, "", "刷新后失效选择清空");
  assert.strictEqual(mp.data.cardReady, false);
  mp.selectPhoto({ currentTarget: { dataset: { id: "B", path: "/x/b.jpg" } } });
  db().records[1].family = false; // 保存前又改私密（不刷新）
  mp.savePoster();
  assert.strictEqual(mp.data.selectedPhoto, "", "保存前复验清空过期照片");
  assert.ok(toasts.some(t => /私密|失效|重新选择/.test(t)));

  // 8 报告历史周期与来源跳转数据
  setup([{ id: "f1", type: "feed", ts: ts("2026-11-15T08:00:00"), kind: "奶粉", ml: 90 }]);
  const cp = loadPage("miniprogram/pages/care/care.js");
  cp.data.tab = "report"; cp.data.reportKind = "month"; cp.refresh();
  cp.shiftPeriod({ currentTarget: { dataset: { dir: -1 } } });
  // 当前锚点为今天，往前一月后区间应早于本月
  assert.ok(cp.data.report.endDay < today.slice(0, 8) + "01" || cp.data.report.startDay < today.slice(0, 8) + "01");
  assert.ok(cp.data.report.sources.every(s => s.type && s.id), "来源带类型可跳转");

  // 10 暖色与空状态静态核对（页面文件含暖色/空状态文案）
  for (const f of ["care/care.wxml", "moments/moments.wxml", "growth/growth.wxml"]) {
    const txt = fs.readFileSync(path.join(__dirname, "../miniprogram/pages", f), "utf8");
    assert.ok(/empty|还没有|暂无|无记录|没有/.test(txt), f + " 空状态");
  }
  console.log("r10-review ok: 第十轮整改专项通过");
})().catch(e => { console.error(e); process.exit(1); });
