// 第十一轮整改永久回归：家人可见隐私过滤与海报保存前复验（虚构数据）。
const assert = require("assert");
const fs = require("fs"), path = require("path");
const I = require("../miniprogram/utils/insights.js");
const ts = s => new Date(s).getTime();

// 1 成长足迹：家人可见模式只留 family===true，false/无标记/出生记录默认私密
const recs = [
  { id: "nPriv", type: "note", ts: ts("2026-12-20T10:00:00"), text: "私密日记", family: false },
  { id: "nNoFlag", type: "note", ts: ts("2026-12-19T10:00:00"), text: "无标记日记" },
  { id: "nStr", type: "note", ts: ts("2026-12-18T12:00:00"), text: "字符串标记", family: "true" },
  { id: "nFam", type: "note", ts: ts("2026-12-18T10:00:00"), text: "家人日记", family: true },
  { id: "b1", type: "birth", ts: ts("2026-10-12T10:00:00") },
  { id: "bFam", type: "birth", ts: ts("2026-10-11T10:00:00"), family: true }];
assert.deepStrictEqual(I.footprints(recs, "2026-10-12", { sharedOnly: true }).map(x => x.id),
  ["nFam", "bFam"], "家人可见足迹不得含私密/无标记日记");
assert.strictEqual(I.footprints(recs, "2026-10-12").length, 6, "全部模式足迹不变");
assert.strictEqual(I.footprints(recs, "2026-10-12", { sharedOnly: false }).length, 6);
// 同类：月份墙/纪念候选家人过滤口径一致（family 不为 true 默认私密）
const mixed = recs.concat([
  { id: "pPriv", type: "photo", ts: ts("2026-12-20T11:00:00"), photoPath: "/x/priv.jpg" },
  { id: "pFam", type: "photo", ts: ts("2026-12-20T12:00:00"), photoPath: "/x/fam.jpg", family: true }]);
const sharedIds = I.monthGroups(mixed, { sharedOnly: true })
  .flatMap(g => g.items.map(r => r.id));
assert.ok(sharedIds.every(id => ["nFam", "bFam", "pFam"].includes(id)), "月份墙家人模式只含家人可见");
assert.deepStrictEqual(I.keepsakePhotos(mixed).map(x => x.id), ["pFam"]);

// 页面 harness
let storage, toasts, previews, saves, drawCb, tempCb;
function setup(records) {
  storage = { "baby-record-v1": { baby: { name: "陶陶", birth: "2026-10-12" },
    stage: "born", records: JSON.parse(JSON.stringify(records)) } };
  toasts = []; previews = []; saves = 0; drawCb = null; tempCb = null;
  global.wx = {
    getStorageSync: k => storage[k],
    setStorageSync: (k, v) => { storage[k] = JSON.parse(JSON.stringify(v)); },
    getFileSystemManager: () => ({ mkdirSync() {}, copyFile(o) { o.success(); },
      unlink(o) { o.success(); }, access(o) { o.success(); } }),
    env: { USER_DATA_PATH: "/mock" },
    showToast: o => toasts.push(o.title),
    showModal: o => { previews.push({ modal: o.title + "|" + o.content }); },
    previewImage: o => previews.push(o),
    hideTabBar() {}, showTabBar() {}, hideShareMenu() {},
    createCanvasContext: () => ({ setFillStyle() {}, fillRect() {}, setFontSize() {},
      setTextAlign() {}, fillText() {}, drawImage() {}, draw(a, cb) { drawCb = cb; } }),
    canvasToTempFilePath: o => { tempCb = () => o.success({ tempFilePath: "/tmp/poster.png" }); },
    saveImageToPhotosAlbum: o => { saves++; o.success({}); } };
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
const ev = dataset => ({ currentTarget: { dataset } });

// 1 页面：切家人可见后足迹同步过滤，切回全部恢复
setup(recs);
let mo = loadPage("miniprogram/pages/moments/moments.js");
mo.onShow();
assert.strictEqual(mo.data.footprints.length, 6);
mo.toggleShared();
assert.deepStrictEqual(mo.data.footprints.map(x => x.id), ["nFam", "bFam"],
  "家人可见模式足迹不得显示私密日记");
mo.toggleShared();
assert.strictEqual(mo.data.footprints.length, 6);

// 同类：家人模式下照片预览/里程碑详情按最新状态复验（旧 dataset 不得绕过）
setup(mixed);
mo = loadPage("miniprogram/pages/moments/moments.js");
mo.onShow(); mo.toggleShared();
db().records.find(r => r.id === "pFam").family = false; // 页面打开后改私密
mo.preview(ev({ id: "pFam", path: "/x/fam.jpg" }));
assert.strictEqual(previews.length, 0, "改私密后家人模式预览必须拦截");
db().records.find(r => r.id === "nFam").family = false;
mo.openMilestone(ev({ id: "nFam", day: "2026-12-18", title: "家人日记" }));
assert.strictEqual(previews.length, 0, "改私密后家人模式里程碑详情必须拦截");
// 全部模式仍可预览自己的私密照片（最新路径为准）
mo.toggleShared();
mo.preview(ev({ id: "pPriv", path: "/x/old.jpg" }));
assert.deepStrictEqual(previews[0].urls, ["/x/priv.jpg"], "预览用最新记录路径");

// 同类：时光页家人预览大图按最新状态复验
setup([{ id: "j1", type: "photo", ts: ts("2026-12-20T10:00:00"),
  photoPath: "/x/j1.jpg", photoDate: "2026-12-20", family: true }]);
let jo = loadPage("miniprogram/pages/journey/journey.js");
jo.data.family = true;
jo.data.cards = [{ date: "2026-12-20", pics: [{ id: "j1", path: "/x/j1.jpg" }], logs: [], plans: [] }];
db().records[0].family = false;
jo.preview(ev({ id: "j1", path: "/x/j1.jpg" }));
assert.strictEqual(previews.length, 0, "时光家人预览改私密后大图必须拦截");

// 2 海报：生成过程中改私密/换路径/被删，保存前复验拦截，绝不调用相册接口
function posterCase(mutate, label) {
  setup([{ id: "P1", type: "photo", ts: ts("2026-12-20T10:00:00"),
    photoPath: "/x/p1.jpg", family: true }]);
  const page = loadPage("miniprogram/pages/moments/moments.js");
  page.onShow(); page.selectPhoto(ev({ id: "P1" }));
  assert.strictEqual(page.data.selectedId, "P1");
  page.savePoster();
  mutate(db().records); // 异步生成期间外部变更
  drawCb && drawCb(); tempCb && tempCb();
  assert.strictEqual(saves, 0, label + "：不得调用 saveImageToPhotosAlbum");
  assert.strictEqual(page.data.selectedId, "", label + "：失效选择清空");
  assert.ok(toasts.some(t => t.includes("私密") || t.includes("失效")), label + "：明确提示");
  assert.strictEqual(page.savingPoster, false, label + "：保存锁释放可重试");
}
posterCase(r => { r[0].family = false; }, "生成中改私密");
posterCase(r => { delete r[0].family; }, "生成中去掉家人标记");
posterCase(r => { r[0].photoPath = "/x/other.jpg"; }, "生成中路径被换");
posterCase(r => { r.length = 0; }, "生成中记录被删");
// 正常路径：状态未变仍保存一次
setup([{ id: "P1", type: "photo", ts: ts("2026-12-20T10:00:00"),
  photoPath: "/x/p1.jpg", family: true }]);
mo = loadPage("miniprogram/pages/moments/moments.js");
mo.onShow(); mo.selectPhoto(ev({ id: "P1" })); mo.savePoster();
drawCb(); tempCb();
assert.strictEqual(saves, 1, "未变更时海报正常保存一次");
assert.strictEqual(mo.savingPoster, false);

// 静态：足迹调用传 sharedOnly、海报保存前复验在 saveImage 之前
const momentsSrc = fs.readFileSync(path.join(__dirname,
  "../miniprogram/pages/moments/moments.js"), "utf8");
assert.ok(/footprints\(db\.records, db\.baby\.birth, \{ sharedOnly: this\.data\.sharedOnly \}\)/
  .test(momentsSrc), "refresh 必须把 sharedOnly 传给足迹");
const saveIdx = momentsSrc.indexOf("saveImageToPhotosAlbum");
const recheckIdx = momentsSrc.lastIndexOf("recheck()", saveIdx);
assert.ok(recheckIdx > momentsSrc.indexOf("canvasToTempFilePath"),
  "异步生成完成后、保存前必须重新校验");
assert.ok(/const recheck = \(\) => \{ const v = I\.validKeepsake\(S\.load\(\)\.records, genId\);/
  .test(momentsSrc), "复验必须读最新库按 id 校验共享状态并比对路径");

console.log("r11-review ok");
