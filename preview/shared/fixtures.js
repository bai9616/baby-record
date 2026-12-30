var state = { page: "record", sub: null, version: "redesign", device: "pm", night: false, nightAuto: true,
  sleeping: true, careTab: "交接", familyReadonly: false, editingId: null, returnDetail: null,
  recDay: 29, trend: "feed", presets: [130, 60, 90, 120, 150],
  todos: [{ t: "维生素 D", s: "每天 1 滴，喂奶后吃", done: false },
    { t: "趴着玩一会儿", s: "醒着的时候练抬头", done: true }],
  showSec: { sleep: true, feed: true, diaper: true, todo: true, detail: true, trend: true },
  babyName: "陶陶", birth: "2026-10-01", role: "爸爸", stage: "已出生",
  feedMode: "", sharedMode: "family", pendingDeletes: 0, familyPreview: false,
  vaccinePlan: "国家程序", shareRange: "从现在开始", shareFromSeq: 0,
  historyShare: false, photoShare: false, handover: "",
  reminders: { feed: true, vitD: true, vaccine: false },
  sleepStart: "19:56", inviteCode: "", inviteExpiresAt: 0,
  stageData: { lmp: "2026-12-01", cycle: "28", due: "2027-06-15" },
  lastBackup: null,
  pendingMember: "奶奶", members: ["陶陶妈", "爸爸"],
  vaccines: [
    { name: "乙肝 · 第 2 针", plan: "2026-12-02", done: true, doneDate: "2026-12-02", place: "社区卫生服务中心" },
    { name: "脊灰 · 第 1 针", plan: "2026-12-02", done: true, doneDate: "2026-12-02", place: "社区卫生服务中心" },
    { name: "百白破 · 第 1 针", plan: "2027-01-05", done: false, doneDate: "", place: "" },
    { name: "脊灰 · 第 2 针", plan: "2027-01-05", done: false, doneDate: "", place: "" }] };

var TODAY = "2026-12-29";

var NOW_TIME = "23:34";

var DB = { seq: 100, records: [], growth: [], photos: [], milestones: [] };

(function seedRecords() {
  var base = [
    { id: "f1", type: "feed", date: TODAY, time: "04:00", amount: 135, kind: "奶粉" },
    { id: "f2", type: "feed", date: TODAY, time: "07:40", amount: 130, kind: "奶粉" },
    { id: "f3", type: "feed", date: TODAY, time: "11:20", amount: 125, kind: "奶粉" },
    { id: "f4", type: "feed", date: TODAY, time: "15:30", amount: 140, kind: "奶粉" },
    { id: "f5", type: "feed", date: TODAY, time: "19:55", amount: 140, kind: "奶粉" },
    { id: "d1", type: "diaper", date: TODAY, time: "04:10", kind: "尿湿" },
    { id: "d2", type: "diaper", date: TODAY, time: "07:55", kind: "混合" },
    { id: "d3", type: "diaper", date: TODAY, time: "10:35", kind: "尿湿" },
    { id: "d4", type: "diaper", date: TODAY, time: "13:00", kind: "便便" },
    { id: "d5", type: "diaper", date: TODAY, time: "16:20", kind: "尿湿" },
    { id: "d6", type: "diaper", date: TODAY, time: "19:40", kind: "尿湿" },
    { id: "s1", type: "sleep", date: TODAY, time: "00:30", endDate: TODAY, endTime: "03:08" },
    { id: "s2", type: "sleep", date: TODAY, time: "08:05", endDate: TODAY, endTime: "10:20" },
    { id: "s3", type: "sleep", date: TODAY, time: "13:10", endDate: TODAY, endTime: "15:44" }
  ];
  /* 近 6 天也种成真记录（虚构），趋势/报告/近7天参考/备份条数都从这里重算，不另写死汇总 */
  var pastFeed = [620, 645, 600, 680, 655, 640];
  var pastSleepH = [13.5, 14.2, 13.8, 14.6, 14.1, 13.9];
  for (var di = 0; di < 6; di++) {
    var dstr = "2026-12-" + (23 + di);
    var total = pastFeed[di], each = Math.floor(total / 5);
    ["04:00", "07:40", "11:20", "15:30", "19:55"].forEach(function (tm, ti) {
      base.push({ id: "pf" + di + ti, type: "feed", date: dstr, time: tm,
        amount: ti === 4 ? total - each * 4 : each, kind: "奶粉" });
    });
    ["04:10", "07:55", "10:35", "13:00", "16:20", "19:40"].forEach(function (tm, ti) {
      base.push({ id: "pd" + di + ti, type: "diaper", date: dstr, time: tm,
        kind: ti === 3 ? "便便" : "尿湿" });
    });
    var restMin = Math.round(pastSleepH[di] * 60) - 420;
    var endH = 12 + Math.floor(restMin / 60), endM = restMin % 60;
    base.push({ id: "ps" + di + "a", type: "sleep", date: dstr, time: "00:00",
      endDate: dstr, endTime: "07:00" });
    base.push({ id: "ps" + di + "b", type: "sleep", date: dstr, time: "12:00",
      endDate: dstr, endTime: (endH < 10 ? "0" : "") + endH + ":" + (endM < 10 ? "0" : "") + endM });
  }
  ["family", "personal"].forEach(function (scope) {
    base.forEach(function (r) {
      var copy = {};
      for (var k in r) copy[k] = r[k];
      copy.id = scope + "-" + r.id;
      copy.scope = scope;
      copy.seq = ++DB.seq;
      DB.records.push(copy);
    });
  });
  /* 家庭待传：最后 2 条家庭记录还没传（待传数从标记重算，不写死） */
  var famRecs = DB.records.filter(function (r) { return r.scope === "family" && r.date === TODAY; });
  famRecs.slice(-2).forEach(function (r) { r.pending = true; });
  DB.growth = [
    { id: "g1", date: "2026-10-01", time: "09:00", height: 50.0, weight: 3.2, head: 34.0, seq: 1 },
    { id: "g2", date: "2026-11-01", time: "09:00", height: 54.5, weight: 4.5, head: 37.0, seq: 2 },
    { id: "g3", date: "2026-12-01", time: "09:00", height: 59.5, weight: 5.8, head: 39.5, seq: 3 },
    { id: "g4", date: TODAY, time: "09:00", height: 62.5, weight: 6.5, head: 41.0, seq: 4 }];
  DB.photos = [
    { id: "ph1", date: TODAY, thumb: 0, private: false, seq: 11 },
    { id: "ph2", date: "2026-12-25", thumb: 1, private: false, seq: 10 },
    { id: "ph3", date: "2026-12-15", thumb: 2, private: false, seq: 9 },
    { id: "ph4", date: "2026-11-20", thumb: 2, private: false, seq: 8 },
    { id: "ph5", date: "2026-11-01", thumb: 0, private: false, seq: 7 },
    { id: "ph6", date: "2026-10-01", thumb: 1, private: false, seq: 6 }];
  DB.milestones = [
    { id: "m1", name: "会抬头了", date: "2026-11-20", done: true, seq: 21 },
    { id: "m2", name: "第一次笑出声", date: "2026-12-15", done: true, seq: 22 },
    { id: "m3", name: "会翻身", date: "", done: false, seq: 23 }];
})();

function defState(k, v) { if (state[k] === undefined) state[k] = v; }

defState("familyName", "陶陶的家庭");

defState("adminView", true);

defState("offline", false);

defState("loggedIn", true);

defState("account", "爸爸的微信");

defState("shareKind", "全部");

defState("photoConfirmed", false);

defState("shareStartDate", "");

defState("previewAs", "");

defState("memberMeta", { "陶陶妈": { role: "管理员", from: "2026-10-01", perm: "可记" },
  "爸爸": { role: "管理员", from: "2026-10-01", perm: "可记" } });

defState("pendingMeta", { role: "家人", from: TODAY, perm: "可记" });

defState("entryOrder", ["todo", "sleep", "feed", "diaper", "detail", "trend"]);

defState("recMonth", 12);

defState("timeExpanded", false);

defState("momentsFilter", "全部");

defState("momentsShown", 4);

defState("carePeriod", "日报");

defState("careOffset", 0);

defState("checkups", [{ id: "ck1", name: "3月龄体检", plan: "2027-01-05", done: false }]);

defState("vacMonth", "2026-12");

defState("profileExtra", { sex: "女", blood: "未填" });

defState("pumping", []);

defState("sleepOwner", "爸爸");

defState("sleepScope", "family");

defState("sleepStartDate", TODAY);

defState("revokedQueue", 0);

defState("historyDays", {});

defState("historySharedDays", {});

defState("vaultState", null);

defState("deleteProgress", -1);

defState("breast", null);

defState("lastRecipe", null);

defState("draft", null);

defState("joinState", "");

defState("folicDone", false);

defState("bagDone", {});

defState("historyWithdrawnDays", {});

defState("historyFailedDays", {});

defState("historyShowAll", false);

defState("restoreSource", null);

defState("importFiles", null);

defState("photoDrafts", null);

defState("backfillDrafts", {});

defState("pendingDeleteQueue", []);

defState("accountStores", {});

defState("revokedMembers", []);

defState("sleepTimers", {});

DB.growth.forEach(function (g) { if (!g.scope) { g.scope = "family"; g.owner = "爸爸的微信"; } });

DB.photos.forEach(function (ph) { if (!ph.scope) { ph.scope = "family"; ph.owner = "爸爸的微信"; } });

DB.milestones.forEach(function (m) { if (!m.scope) { m.scope = "family"; m.owner = "爸爸的微信"; } });

DB.records.forEach(function (r) {
  if (!r.owner) r.owner = "爸爸的微信";
  if (!r.author) r.author = "爸爸";
});

state.sleepTimers["爸爸的微信|family"] = { account: "爸爸的微信", scope: "family",
  owner: "爸爸", startDate: TODAY, start: state.sleepStart };

var INITIAL_PERSONAL = JSON.parse(JSON.stringify(
  DB.records.filter(function (r) { return r.scope === "personal"; })));
