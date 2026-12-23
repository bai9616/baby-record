// R-045 专项（虚构隔离样本）：记录校验/奶量/分类详情/批量/成长/页面撤销与补录。
const assert = require("assert");
const fs = require("fs"), path = require("path");
const X = require("../miniprogram/utils/r045.js");
const I = require("../miniprogram/utils/insights.js");
const ts = s => new Date(s).getTime();
const NOW = ts("2026-12-21T12:00:00");

// A4 奶量：常用优先、10–300 档位、自定义 125、未记录、记忆
const db0 = { records: [{ id: "a", type: "feed", ts: ts("2026-12-20T08:00:00"), kind: "奶粉", ml: 125 }] };
assert.strictEqual(X.lastValidMl(db0.records, db0), 125);
const opts = X.milkOptions(db0, [60, 90, 120, 150]);
assert.deepStrictEqual(opts.slice(0, 5), [125, 60, 90, 120, 150]);
assert.ok(opts.includes(10) && opts.includes(300) && opts.includes(130));
assert.strictEqual(new Set(opts).size, opts.length);
assert.strictEqual(X.validateCareEntry({ type: "feed", ts: NOW - 6e4, kind: "奶粉", mlMissing: true }, [], NOW).record.mlMissing, true);
assert.strictEqual(X.validateCareEntry({ type: "feed", ts: NOW - 6e4, kind: "奶粉", ml: 125 }, [], NOW).record.ml, 125);
assert.ok(!X.validateCareEntry({ type: "feed", ts: NOW + 6e4, kind: "奶粉", ml: 120 }, [], NOW).ok, "未来拦截");
assert.ok(!X.validateCareEntry({ type: "feed", ts: NOW - 6e4, kind: "奶粉", ml: 0 }, [], NOW).ok);
assert.ok(X.validateCareEntry({ type: "feed", ts: NOW - 6e4, kind: "母乳", minutes: 15 }, [], NOW).ok);
assert.ok(!X.validateCareEntry({ type: "feed", ts: NOW - 6e4, kind: "辅食", food: " " }, [], NOW).ok);

// A3 重复/睡眠倒序重叠/尿布混合别名
const recs = [
  { id: "f1", type: "feed", ts: ts("2026-12-20T08:00:00"), kind: "奶粉", ml: 120 },
  { id: "f2", type: "feed", ts: ts("2026-12-20T11:00:00"), kind: "奶粉", mlMissing: true, ml: 0 },
  { id: "f3", type: "feed", ts: ts("2026-12-20T12:00:00"), kind: "辅食", food: "米粉", ml: 999 },
  { id: "d1", type: "diaper", ts: ts("2026-12-20T09:00:00"), kind: "尿+便" },
  { id: "s1", type: "sleep", ts: ts("2026-12-19T23:30:00"), startTs: ts("2026-12-19T23:30:00"), endTs: ts("2026-12-20T01:30:00"), minutes: 120 },
  { id: "s2", type: "sleep", ts: ts("2026-12-20T13:00:00"), startTs: ts("2026-12-20T13:00:00"), endTs: ts("2026-12-20T14:00:00"), minutes: 60 }
];
assert.ok(!X.validateCareEntry({ type: "feed", ts: recs[0].ts, kind: "奶粉", ml: 120 }, recs, NOW).ok, "重复拦截");
assert.ok(X.validateCareEntry({ type: "feed", ts: recs[0].ts, kind: "奶粉", ml: 120 }, recs, NOW, "f1").ok, "编辑自身不算重复");
assert.ok(!X.validateCareEntry({ type: "sleep", startTs: NOW - 36e5, endTs: NOW - 72e5 }, recs, NOW).ok, "倒序拦截");
assert.ok(!X.validateCareEntry({ type: "sleep", startTs: ts("2026-12-20T13:30:00"), endTs: ts("2026-12-20T14:30:00") }, recs, NOW).ok, "重叠拦截");
assert.strictEqual(X.validateCareEntry({ type: "diaper", ts: NOW - 6e4, kind: "尿+便" }, [], NOW).record.kind, "混合");
assert.ok(!X.parseDateTime("2026-02-31", "10:00"), "非法日期拦截");

// A5 分类详情：交集、间隔、缺奶量、混合一次、睡眠裁剪+睡前清醒
let det = X.categoryDetail(recs, "feed", ts("2026-12-20T00:00:00"), ts("2026-12-21T00:00:00"));
assert.strictEqual(det.stats.count, 2); assert.strictEqual(det.stats.ml, 120); assert.strictEqual(det.stats.missingMl, 1);
assert.strictEqual(det.rows.find(r => r.id === "f2").intervalMin, 180);
det = X.categoryDetail(recs, "diaper", ts("2026-12-20T00:00:00"), ts("2026-12-21T00:00:00"));
assert.strictEqual(det.stats.count, 1); assert.strictEqual(det.stats.mixed, 1);
det = X.categoryDetail(recs, "sleep", ts("2026-12-20T00:00:00"), ts("2026-12-21T00:00:00"));
assert.strictEqual(det.stats.sleepMin, 90 + 60, "跨界裁剪");
assert.strictEqual(det.rows.find(r => r.id === "s2").awakeBeforeMin, 690);
const sum = I.daySummary(recs, "2026-12-20", NOW);
assert.strictEqual(sum.feedCount, 2); assert.strictEqual(sum.feedMl, 120); assert.strictEqual(sum.missingMl, 1);
assert.strictEqual(sum.diaperCounts["混合"], 1);

// A6 批量：统一/逐条、勾选顺序批改、数量不符、逐行错、双去重、跨月年
let rows = X.buildBatchRows("2026-12-20", "09:40,12:30\n15:10", "120");
assert.deepStrictEqual(rows.map(r => r.ml), [120, 120, 120]);
rows = X.buildBatchRows("2026-12-31", "23:50", "90,100");
assert.ok(rows[0].error.includes("不一致"));
rows = X.buildBatchRows("2026-12-20", "09:40 12:30 15:10", "120,90,125");
assert.deepStrictEqual(rows.map(r => r.ml), [120, 90, 125]);
rows[1].checked = false;
let applied = X.applyMilkToChecked(rows, "100,110");
assert.ok(applied.ok); assert.deepStrictEqual(applied.rows.map(r => r.ml), [100, 90, 110], "按勾选顺序");
applied = X.applyMilkToChecked(rows, "100,110,120");
assert.ok(!applied.ok && applied.rows[0].error, "数量不符逐行提示");
rows = X.buildBatchRows("2026-12-20", "08:00,08:00,25:00", "120");
rows = X.validateBatchRows(rows, recs, NOW);
assert.strictEqual(rows[0].status, "重复", "与库内去重");
assert.strictEqual(rows[1].status, "重复", "批内去重");
assert.ok(rows[2].error, "非法时间逐行错");
const imported = [{ id: "x", type: "feed", ts: ts("2026-12-20T16:00:00"), kind: "奶粉", ml: 120, batchKey: X.batchKey({ ts: ts("2026-12-20T16:00:00"), ml: 120 }) }];
rows = X.validateBatchRows(X.buildBatchRows("2026-12-20", "16:00", "120"), imported, NOW);
assert.strictEqual(rows[0].status, "已导入", "防重复导入/重试跳过");

// B 成长校验：禁空、测量范围、体检独立、纯照片日记
assert.ok(!X.validateGrowthEntry("diary", { ts: NOW, text: "", photoCount: 0 }, NOW).ok);
assert.ok(X.validateGrowthEntry("diary", { ts: NOW, text: "", photoCount: 2 }, NOW).ok);
assert.ok(!X.validateGrowthEntry("growth", { ts: NOW, height: -1 }, NOW).ok);
assert.ok(X.validateGrowthEntry("growth", { ts: NOW, weight: 7.2 }, NOW).ok);
assert.strictEqual(X.validateGrowthEntry("exam", { ts: NOW, text: "", photoCount: 1 }, NOW).record.type, "exam");
assert.ok(!X.validateGrowthEntry("milestone", { ts: NOW, text: "" }, NOW).ok);

// 初审整改2/4 固定时钟：凌晨/上午/中午/下午新建成长记录不误判未来；编辑保留原始时间戳
for (const hm of ["00:30", "08:00", "12:00", "15:30"]) {
  const at = ts("2026-12-22T" + hm + ":00");
  const gts = X.growthTs({ date: "2026-12-22", origTs: null }, at);
  assert.strictEqual(gts, at, hm + " 新建用当前时刻");
  assert.ok(X.validateGrowthEntry("diary", { ts: gts, text: "x" }, at).ok, hm + " 不误判未来");
}
const origTs = ts("2026-12-20T09:15:30");
assert.strictEqual(X.growthTs({ date: "2026-12-20", origTs }, NOW), origTs, "未改日期保留原始时间戳");
assert.strictEqual(X.growthTs({ date: "2026-12-19", origTs }, NOW), ts("2026-12-19T09:15:00"), "改日期保留原始时分");
assert.strictEqual(X.growthTs({ date: "2026-12-21", origTs }, ts("2026-12-21T08:00:00")),
  ts("2026-12-21T08:00:00"), "改到今天上午用当前时刻不误判未来");
assert.ok(!X.validateGrowthEntry("diary",
  { ts: X.growthTs({ date: "2026-12-23", origTs: null }, NOW), text: "x" }, NOW).ok, "未来日期仍拦截");
// 初审整改3：补录/编辑睡眠与进行中睡眠重叠拦截（跨日、相接放行、编辑自身排除已有记录）
const ongoing = ts("2026-12-21T09:00:00");
assert.ok(!X.validateCareEntry({ type: "sleep", startTs: ts("2026-12-21T08:30:00"),
  endTs: ts("2026-12-21T09:30:00") }, [], NOW, undefined, { sleepingStart: ongoing }).ok, "与进行中睡眠重叠拦截");
assert.ok(!X.validateCareEntry({ type: "sleep", startTs: ts("2026-12-20T23:00:00"),
  endTs: ts("2026-12-21T09:30:00") }, [], NOW, undefined, { sleepingStart: ongoing }).ok, "跨日与进行中睡眠重叠拦截");
assert.ok(X.validateCareEntry({ type: "sleep", startTs: ts("2026-12-21T07:00:00"),
  endTs: ts("2026-12-21T08:00:00") }, [], NOW, undefined, { sleepingStart: null }).ok, "sleepingStart=null 不误拦");
assert.ok(X.validateCareEntry({ type: "sleep", startTs: ts("2026-12-21T07:00:00"),
  endTs: ongoing }, [], NOW, undefined, { sleepingStart: ongoing }).ok, "与进行中睡眠相接放行");
assert.ok(!X.validateCareEntry({ type: "sleep", startTs: ts("2026-12-21T08:30:00"),
  endTs: ts("2026-12-21T09:30:00") }, recs, NOW, "s2", { sleepingStart: ongoing }).ok, "编辑睡眠同样拦截进行中重叠");

// 页面冒烟：快捷撤销只删目标、补录保存并继续、批量中途失败重试不重不漏
let storage = { "baby-record-v1": { baby: { name: "虚构", birth: "2026-10-12" }, stage: "born", records: [] } };
let failSave = false, toasts = [];
global.wx = { getStorageSync: k => storage[k] && JSON.parse(JSON.stringify(storage[k])),
  setStorageSync: (k, v) => { if (failSave) throw new Error("disk full"); storage[k] = JSON.parse(JSON.stringify(v)); },
  removeStorageSync: k => delete storage[k],
  getFileSystemManager: () => ({ mkdirSync() {}, unlink(o) { o.success(); }, access(o) { o.success(); },
    copyFile(o) { o.success(); } }),
  env: { USER_DATA_PATH: "/mock" }, showToast: o => toasts.push(o.title), showModal: o => o.success({ confirm: true }),
  navigateTo() {}, navigateBack() {}, setNavigationBarTitle() {}, pageScrollTo() {}, previewImage() {},
  hideTabBar() {}, showTabBar() {}, hideShareMenu() {}, hideLoading() {}, showLoading() {} };
let pageDef = null; global.Page = d => { pageDef = d; }; global.getApp = () => ({});
function loadPage(p) { delete require.cache[require.resolve(p)]; require(p);
  return Object.assign({}, pageDef, { data: JSON.parse(JSON.stringify(pageDef.data)),
    setData(patch, cb) { Object.assign(this.data, patch); if (cb) cb(); } }); }
const tl = loadPage("../miniprogram/pages/timeline/timeline.js");
tl.onShow();
tl.chooseFeed({ currentTarget: { dataset: { ml: 120 } } }); tl.confirmFeed();
assert.strictEqual(storage["baby-record-v1"].records.length, 1);
assert.strictEqual(storage["baby-record-v1"].lastFeedMl, 120, "成功才记忆奶量");
tl.chooseDiaper({ currentTarget: { dataset: { kind: "尿" } } }); tl.confirmDiaper();
assert.strictEqual(storage["baby-record-v1"].records.length, 2);
tl.undoLast(); // 只撤销尿布，喂奶保留
assert.strictEqual(storage["baby-record-v1"].records.length, 1);
assert.strictEqual(storage["baby-record-v1"].records[0].type, "feed");
// 补录弹窗：保存并继续保留输入，重复拦截，失败不覆盖奶量记忆
tl.openLate({ currentTarget: { dataset: { tab: "feed" } } });
tl.setData({ late: { ...tl.data.late, date: "2026-12-20", time: "09:40", ml: 125, customMl: "" } });
tl.saveLate({ currentTarget: { dataset: { keep: 1 } } });
assert.ok(tl.data.late && tl.data.late.savedMsg.includes("核对下一条"));
assert.strictEqual(storage["baby-record-v1"].lastFeedMl, 125);
tl.saveLate({ currentTarget: { dataset: { keep: 1 } } }); // 同时间同奶量重复
assert.ok(tl.data.late.error.includes("相同"));
assert.strictEqual(storage["baby-record-v1"].records.filter(r => r.ml === 125).length, 1);
failSave = true;
tl.setData({ late: { ...tl.data.late, time: "10:40", ml: 90 } });
tl.saveLate({ currentTarget: { dataset: {} } });
assert.ok(tl.data.late.error.includes("保存失败"), "失败保留输入");
failSave = false;
assert.strictEqual(storage["baby-record-v1"].lastFeedMl, 125, "失败不覆盖奶量记忆");
// 批量：预览→确认→重复确认不重复；中途失败后重试不重不漏
tl.openBatch();
tl.setData({ batch: { ...tl.data.batch, date: "2026-12-19", times: "08:00,11:00", mls: "90,100" } });
tl.batchPreview(false); tl.confirmBatch();
const batchCount = () => storage["baby-record-v1"].records.filter(r => r.batchKey).length;
assert.strictEqual(batchCount(), 2);
tl.confirmBatch(); assert.strictEqual(batchCount(), 2, "防重复导入");
tl.openBatch();
tl.setData({ batch: { ...tl.data.batch, date: "2026-12-18", times: "08:00,11:00", mls: "80" } });
tl.batchPreview(false);
let saves = 0; const origSet = global.wx.setStorageSync;
global.wx.setStorageSync = (k, v) => { if (++saves === 2) throw new Error("mid fail"); origSet(k, v); };
tl.confirmBatch();
global.wx.setStorageSync = origSet;
assert.strictEqual(batchCount(), 3, "中途失败已写一条保留");
tl.confirmBatch();
assert.strictEqual(batchCount(), 4, "重试补齐且不重复");
// 时光成长：草稿保护、体检私密、家人过滤
const jn = loadPage("../miniprogram/pages/journey/journey.js");
jn.onShow();
jn.openGrowth({ currentTarget: { dataset: { kind: "exam" } } });
jn.growthInput({ currentTarget: { dataset: { k: "text" } }, detail: { value: "满月体检正常" } });
jn.closeGrowth();
assert.ok(storage["baby-record-r045-draft"], "关闭保留草稿");
jn.resumeDraft(); assert.strictEqual(jn.data.growthSheet.text, "满月体检正常");
return jn.saveGrowth().then(() => {
  const exam = storage["baby-record-v1"].records.find(r => r.type === "exam");
  assert.ok(exam && exam.family !== true, "体检默认私密");
  assert.ok(!storage["baby-record-r045-draft"], "保存后清草稿");
  jn.setData({ family: true }); jn.draw();
  assert.ok(!jn.data.growthList.some(r => r.id === exam.id), "私密体检不进共享");
  // 初审整改1/4 页面级：编辑共享日记期间照片改私密，保存旧草稿不回退共享；原始时间保留
  return (async () => {
    const dbNow = () => storage["baby-record-v1"];
    dbNow().records.push(
      { id: "n045", type: "note", ts: ts("2026-12-20T09:15:30"), text: "旧日记", note: "", family: true },
      { id: "p045", type: "photo", ts: ts("2026-12-20T09:15:30"), parentId: "n045", photoPath: "/x/p045.jpg", family: true },
      { id: "p046", type: "photo", ts: ts("2026-12-20T09:15:30"), parentId: "n045", photoPath: "/x/p046.jpg", family: true });
    jn.setData({ family: false });
    jn.editGrowth({ currentTarget: { dataset: { id: "n045" } } });
    dbNow().records.find(r => r.id === "p045").family = false; // 编辑期间单独改私密
    delete dbNow().records.find(r => r.id === "p046").family; // 另一张共享标记被清（非 true 即私密）
    jn.growthInput({ currentTarget: { dataset: { k: "text" } }, detail: { value: "新日记" } });
    await jn.saveGrowth();
    assert.strictEqual(dbNow().records.find(r => r.id === "p045").family, false, "照片改私密后保存旧草稿不回退共享");
    assert.notStrictEqual(dbNow().records.find(r => r.id === "p046").family, true, "共享标记被清后不回退");
    assert.strictEqual(dbNow().records.find(r => r.id === "n045").ts, ts("2026-12-20T09:15:30"), "编辑未改日期保留原始时间戳");
    jn.setData({ family: true }); jn.draw();
    assert.ok(!jn.data.growthList.some(r => (r.photos || []).some(x => x.id === "p045")), "私密照片不进共享面");
    jn.setData({ family: false });
    // 第一轮复审剩余 P0：再次打开仅改文字，私密照片不得被日记共享状态自动恢复共享。
    // 混合权限：p045 私密、p046 无标记（私密）、p047 共享，连续多次编辑各保持最新状态。
    dbNow().records.push({ id: "p047", type: "photo", ts: ts("2026-12-20T09:15:30"),
      parentId: "n045", photoPath: "/x/p047.jpg", family: true });
    const fam = id => dbNow().records.find(r => r.id === id).family;
    for (let round = 2; round <= 3; round++) {
      jn.editGrowth({ currentTarget: { dataset: { id: "n045" } } });
      jn.growthInput({ currentTarget: { dataset: { k: "text" } }, detail: { value: "第" + round + "次编辑" } });
      await jn.saveGrowth();
      assert.strictEqual(fam("p045"), false, "第" + round + "次仅改文字不恢复私密照片共享");
      assert.notStrictEqual(fam("p046"), true, "第" + round + "次无标记照片不恢复共享");
      assert.strictEqual(fam("p047"), true, "第" + round + "次混合权限共享照片保持共享");
    }
    // 日记共享开关不是照片权限操作：关再开日记共享，私密照片仍私密、共享照片仍共享
    jn.editGrowth({ currentTarget: { dataset: { id: "n045" } } });
    jn.growthShared({ detail: { value: false } });
    await jn.saveGrowth();
    assert.strictEqual(fam("n045"), false, "日记共享开关关闭生效");
    assert.strictEqual(fam("p045"), false); assert.strictEqual(fam("p047"), true, "关日记共享不顺带改照片权限");
    jn.editGrowth({ currentTarget: { dataset: { id: "n045" } } });
    jn.growthShared({ detail: { value: true } });
    await jn.saveGrowth();
    assert.strictEqual(fam("n045"), true, "日记共享开关打开生效");
    assert.strictEqual(fam("p045"), false, "开日记共享不恢复私密照片");
    assert.notStrictEqual(fam("p046"), true, "开日记共享不恢复无标记照片");
    assert.strictEqual(fam("p047"), true);
    // 旧草稿（无 photoBase 基线、跨重启恢复）：保存不得覆盖照片最新权限
    jn.editGrowth({ currentTarget: { dataset: { id: "n045" } } });
    const oldDraft = { ...jn.data.growthSheet, text: "旧草稿编辑" };
    delete oldDraft.photoBase;
    jn.persistDraft(oldDraft);
    jn.setData({ growthSheet: null });
    jn.resumeDraft(); // 模拟重启后恢复草稿
    await jn.saveGrowth();
    assert.strictEqual(fam("p045"), false, "无基线旧草稿不恢复私密照片");
    assert.notStrictEqual(fam("p046"), true, "无基线旧草稿不恢复无标记照片");
    assert.strictEqual(fam("p047"), true, "无基线旧草稿不改共享照片");
    // 共享预览：只见严格 family===true 的照片，私密/无标记不进共享面
    jn.setData({ family: true }); jn.draw();
    const sharedPhotos = (jn.data.growthList.find(r => r.id === "n045") || { photos: [] }).photos.map(x => x.id);
    assert.deepStrictEqual(sharedPhotos, ["p047"], "共享预览仅含共享照片");
    const sharedPics = jn.data.cards.flatMap(c => (c.pics || []).map(p => p.id));
    assert.ok(!sharedPics.includes("p045") && !sharedPics.includes("p046"), "共享时光面不含私密照片");
    assert.deepStrictEqual(sharedPhotos.concat(sharedPics).filter(id=>id==="p047"), ["p047"], "共享照片跨日记和照片墙只展示一次");
    jn.setData({ family: false });
    // 照片被删期间保存：不复活已删照片
    jn.editGrowth({ currentTarget: { dataset: { id: "n045" } } });
    dbNow().records = dbNow().records.filter(r => r.id !== "p045");
    await jn.saveGrowth();
    assert.ok(!dbNow().records.some(r => r.id === "p045"), "编辑期间被删照片不复活");
  })().then(() => {
  // 静态：入口顺序与排除项
  const wxml = fs.readFileSync(path.join(__dirname, "../miniprogram/pages/timeline/timeline.wxml"), "utf8");
  const markers=["今日汇总","快捷睡眠","快捷喂奶","快捷尿布","手动批量补录"].map(k=>wxml.indexOf(k))
  assert.ok(markers.every((n,i)=>n>=0&&(!i||n>markers[i-1])))
  assert.ok(wxml.includes('data-url="/pages/family/family"') && wxml.includes('bindtap="toggleSleep"'))
  assert.ok(wxml.indexOf("今日汇总") < wxml.indexOf("快捷喂奶") && wxml.indexOf("快捷喂奶") < wxml.indexOf("手动批量补录"));
  assert.ok(!/截图识别|OCR|模拟数据|重置体验/.test(wxml), "不带 OCR/模拟/重置");
  console.log("r045 ok: 记录/补录/批量/成长/撤销专项通过");
  });
}).catch(e => { console.error(e); process.exit(1); });
