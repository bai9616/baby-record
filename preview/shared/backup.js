function snapshotAll() {
  return JSON.parse(JSON.stringify({ records: DB.records, growth: DB.growth,
    photos: DB.photos, milestones: DB.milestones, vaccines: state.vaccines,
    todos: state.todos, reminders: state.reminders, members: state.members,
    pendingMember: state.pendingMember, memberMeta: state.memberMeta,
    pendingMeta: state.pendingMeta, birth: state.birth, babyName: state.babyName,
    role: state.role, stage: state.stage, stageData: state.stageData,
    feedMode: state.feedMode, presets: state.presets, shareRange: state.shareRange,
    shareFromSeq: state.shareFromSeq, shareStartDate: state.shareStartDate,
    shareKind: state.shareKind, historyShare: state.historyShare,
    historySharedDays: state.historySharedDays,
    historyWithdrawnDays: state.historyWithdrawnDays,
    photoShare: state.photoShare, photoConfirmed: state.photoConfirmed,
    familyName: state.familyName, profileExtra: state.profileExtra,
    pumping: state.pumping, checkups: state.checkups, entryOrder: state.entryOrder,
    showSec: state.showSec, bagDone: state.bagDone, folicDone: state.folicDone,
    sleepTimers: state.sleepTimers, pendingDeleteQueue: state.pendingDeleteQueue,
    pendingDeletes: state.pendingDeletes, seq: DB.seq }));
}

function restoreAll(snap) {
  DB.records = snap.records; DB.growth = snap.growth; DB.photos = snap.photos;
  DB.milestones = snap.milestones; state.vaccines = snap.vaccines;
  state.todos = snap.todos; state.members = snap.members;
  state.pendingMember = snap.pendingMember;
  if (snap.memberMeta) state.memberMeta = snap.memberMeta;
  if (snap.pendingMeta) state.pendingMeta = snap.pendingMeta;
  if (snap.reminders) state.reminders = snap.reminders;
  state.birth = snap.birth; state.babyName = snap.babyName; state.role = snap.role;
  if (snap.stage) state.stage = snap.stage;
  if (snap.stageData) state.stageData = snap.stageData;
  if (snap.feedMode !== undefined) state.feedMode = snap.feedMode;
  if (snap.presets) state.presets = snap.presets;
  if (snap.shareRange) state.shareRange = snap.shareRange;
  if (snap.shareFromSeq !== undefined) state.shareFromSeq = snap.shareFromSeq;
  if (snap.shareStartDate !== undefined) state.shareStartDate = snap.shareStartDate;
  if (snap.shareKind) state.shareKind = snap.shareKind;
  if (snap.historyShare !== undefined) state.historyShare = snap.historyShare;
  if (snap.historySharedDays) state.historySharedDays = snap.historySharedDays;
  if (snap.historyWithdrawnDays) state.historyWithdrawnDays = snap.historyWithdrawnDays;
  if (snap.photoShare !== undefined) state.photoShare = snap.photoShare;
  if (snap.photoConfirmed !== undefined) state.photoConfirmed = snap.photoConfirmed;
  if (snap.familyName) state.familyName = snap.familyName;
  if (snap.profileExtra) state.profileExtra = snap.profileExtra;
  if (snap.pumping) state.pumping = snap.pumping;
  if (snap.checkups) state.checkups = snap.checkups;
  if (snap.entryOrder) state.entryOrder = snap.entryOrder;
  if (snap.showSec) state.showSec = snap.showSec;
  if (snap.bagDone) state.bagDone = snap.bagDone;
  if (snap.folicDone !== undefined) state.folicDone = snap.folicDone;
  if (snap.sleepTimers) state.sleepTimers = snap.sleepTimers;
  if (snap.pendingDeleteQueue) state.pendingDeleteQueue = snap.pendingDeleteQueue;
  state.pendingDeletes = snap.pendingDeletes; DB.seq = snap.seq;
  syncSleepLegacy();
}

function countsFromSnap(snap, kind) {
  var recs = snap.records || [];
  return {
    feed: recs.filter(function (r) { return r.type === "feed"; }).length,
    diaper: recs.filter(function (r) { return r.type === "diaper"; }).length,
    sleep: recs.filter(function (r) { return r.type === "sleep"; }).length,
    photos: kind === "轻备份" ? 0 : (snap.photos || []).length,
    growth: (snap.growth || []).length,
    milestones: (snap.milestones || []).filter(function (m) { return m.done; }).length,
    vaccines: (snap.vaccines || []).filter(function (v) { return v.done; }).length,
    todos: (snap.todos || []).length,
    total: recs.length };
}

function backupCounts() { return countsFromSnap(snapshotAll()); }

function verifyAssociations(repair) {
  var issues = [];
  DB.records.slice().forEach(function (r) {
    if (r.growthId && !DB.growth.some(function (g) { return g.id === r.growthId; })) {
      issues.push("成长记录找不到测量：" + r.date + " " + (r.label || ""));
      if (repair) DB.records = DB.records.filter(function (x) { return x.id !== r.id; });
    }
    if (r.milestoneId && !DB.milestones.some(function (m) { return m.id === r.milestoneId; })) {
      issues.push("里程碑记录找不到里程碑：" + r.date);
      if (repair) r.milestoneId = "";
    }
  });
  state.vaccines.forEach(function (v) {
    if (v.recordId && !byId(v.recordId)) {
      issues.push("疫苗「" + v.name + "」的关联记录不在了");
      if (repair) v.recordId = "";
    }
  });
  DB.milestones.forEach(function (m) {
    if (m.done && !DB.records.some(function (r) { return r.milestoneId === m.id; }))
      issues.push("里程碑「" + m.name + "」已达成但没有关联记录（保留里程碑本身）");
  });
  return issues;
}

function diffList(cur, snap, keyFn) {
  keyFn = keyFn || function (x) { return x.id; };
  var curBy = {}, snapBy = {};
  cur.forEach(function (x) { curBy[keyFn(x)] = x; });
  snap.forEach(function (x) { snapBy[keyFn(x)] = x; });
  var d = { localNew: [], backupOnly: [], modified: [], same: 0 };
  cur.forEach(function (x) {
    if (!snapBy[keyFn(x)]) d.localNew.push(x);
    else if (JSON.stringify(x) !== JSON.stringify(snapBy[keyFn(x)])) d.modified.push(x);
    else d.same += 1;
  });
  snap.forEach(function (x) { if (!curBy[keyFn(x)]) d.backupOnly.push(x); });
  return d;
}

function restoreSource() { return state.restoreSource || state.lastBackup; }

function restoreDiff() {
  var lb = restoreSource();
  if (!lb) return null;
  var s = lb.snap;
  return { records: diffList(DB.records, s.records),
    photos: diffList(DB.photos, s.photos || []),
    growth: diffList(DB.growth, s.growth || []),
    milestones: diffList(DB.milestones, s.milestones || []),
    vaccines: diffList(state.vaccines, s.vaccines || [], function (v) { return v.name; }),
    todos: diffList(state.todos, s.todos || [], function (t) { return t.t; }) };
}
