function canWrite() {
  if (state.sharedMode === "family" && !state.loggedIn) return false;
  return !(state.sharedMode === "family" && state.familyReadonly);
}

function canAdmin() { return state.loggedIn && canWrite() && state.adminView; }

function guardWrite() {
  if (canWrite()) return true;
  showToast(!state.loggedIn && state.sharedMode === "family"
    ? "还没登录，家庭记录不能记；切到个人记录可先记本机，登录后绑定。"
    : "家庭只读，只能看，不能记。切回管理员视角再记。"); return false;
}

function guardAdmin() {
  if (canAdmin()) return true;
  showToast(state.familyReadonly ? "只读视角不能做家庭管理，切回管理员视角再操作"
    : "当前不是管理员视角，先切回管理员视角"); return false;
}

function memberFromDate() {
  if (!state.familyPreview || !state.previewAs) return "";
  var meta = state.memberMeta[state.previewAs];
  return meta && meta.from ? meta.from : "";
}

function previewViewerOk() {
  if (!state.familyPreview) return true;
  if (state.shareRange === "停止共享") return false;
  if (state.previewAs && state.members.indexOf(state.previewAs) === -1) return false;
  return true;
}

function historyDateVisible(date) {
  if (!date || date >= TODAY) return true;
  return !!(state.historyShare && state.historySharedDays[date] &&
    !state.historyWithdrawnDays[date]);
}

function seqVisible(seq, date) {
  if (!previewViewerOk()) return false;
  var from = memberFromDate();
  if (from && date && date < from) return false;
  if (state.shareRange === "从现在开始" && seq != null && seq <= state.shareFromSeq) return false;
  if (date && date < TODAY && !historyDateVisible(date)) return false;
  return true;
}

function recVisible(r) {
  if (!state.familyPreview) return r.scope === state.sharedMode;
  if (r.scope !== "family" || r.private) return false;
  if (r.editType === "吸奶") return false;
  if (state.shareKind === "只照片") return false;
  return seqVisible(r.seq, r.date);
}

function photoVisible(ph) {
  if (!state.familyPreview) return (ph.scope || "family") === state.sharedMode;
  if ((ph.scope || "family") !== "family") return false;
  if (ph.private || !state.photoShare || !state.photoConfirmed) return false;
  if (state.shareKind === "只记录") return false;
  return seqVisible(ph.seq, ph.date);
}

function growthVisible(g) {
  if (!state.familyPreview) return (g.scope || "family") === state.sharedMode;
  if ((g.scope || "family") !== "family") return false;
  if (state.shareKind === "只照片") return false;
  return seqVisible(g.seq, g.date);
}

function mileVisible(m) {
  if (!state.familyPreview) return (m.scope || "family") === state.sharedMode;
  if ((m.scope || "family") !== "family") return false;
  if (state.shareKind === "只照片") return false;
  return seqVisible(m.seq, m.date);
}

function familyRecVisible(r) {
  if (r.scope !== "family" || r.private || state.shareRange === "停止共享") return false;
  if (state.shareKind === "只照片") return false;
  if (state.shareRange === "从现在开始" && r.seq <= state.shareFromSeq) return false;
  if (r.date < TODAY && !historyDateVisible(r.date)) return false;
  return true;
}

function addRecord(rec) {
  rec.id = "r" + (++DB.seq); rec.seq = DB.seq;
  if (!rec.scope) rec.scope = state.sharedMode;
  if (!rec.date) rec.date = recDateStr();
  if (!rec.time) rec.time = NOW_TIME;
  if (!rec.owner) rec.owner = state.account;
  if (!rec.author) rec.author = state.role;
  rec.pending = rec.scope === "family" && state.loggedIn &&
    state.shareRange !== "停止共享";
  rec.localOnly = !rec.pending && rec.scope === "family";
  DB.records.push(rec);
  return rec;
}

function pendingItems() {
  var items = [];
  DB.records.forEach(function (r) {
    if (r.scope === "family" && r.pending && r.owner === state.account)
      items.push({ kind: "record", item: r, label: r.date + " " + r.time + " " + recordLabel(r) });
  });
  DB.photos.forEach(function (ph) {
    if (ph.pending && ph.owner === state.account)
      items.push({ kind: "photo", item: ph, label: ph.date + " 照片" + (ph.note ? "「" + ph.note + "」" : "") });
  });
  state.pendingDeleteQueue.forEach(function (d) {
    if (d.owner === state.account)
      items.push({ kind: "delete", item: d, label: "删除：" + d.label });
  });
  return items;
}

function pendingCount() { return pendingItems().length; }

function retryPending() {
  var items = pendingItems();
  if (!items.length) { showToast("没有待传的了"); return; }
  var sent = [], kept = [];
  items.forEach(function (entry) {
    var it = entry.item, reason = "";
    if (!state.loggedIn) reason = "还没登录";
    else if (state.familyReadonly) reason = "家庭只读，不能传";
    else if (state.offline) reason = "断网中";
    else if (state.shareRange === "停止共享") reason = "已停止共享";
    else if (it.author && state.members.indexOf(it.author) === -1 &&
        it.author !== state.role) reason = it.author + "已被撤权";
    else if (entry.kind === "record" && it.private) reason = "私人备注不共享";
    else if (entry.kind === "record" && state.shareKind === "只照片") reason = "共享类别是只照片";
    else if (entry.kind === "photo" && state.shareKind === "只记录") reason = "共享类别是只记录";
    else if (entry.kind === "photo" && (!state.photoShare || !state.photoConfirmed))
      reason = "照片还没单独确认共享";
    else if (state.shareRange === "从现在开始" && it.seq != null &&
        it.seq <= state.shareFromSeq) reason = "在共享起点之前";
    else if (it.date && it.date < TODAY && !historyDateVisible(it.date))
      reason = "历史日期还没逐日确认共享";
    if (reason) { kept.push({ label: entry.label, reason: reason }); return; }
    if (entry.kind === "delete") {
      state.pendingDeleteQueue = state.pendingDeleteQueue.filter(function (d) { return d !== it; });
    } else it.pending = false;
    sent.push(entry.label);
  });
  render();
  if (!kept.length) { showToast("都传给家人了（" + sent.length + " 条）"); return; }
  openSheet("待传结果",
    '<p class="sheet-note">传成功 ' + sent.length + " 条，保留 " + kept.length +
    " 条（没清掉，处理好再重试）。</p>" +
    '<div class="cell-list">' + kept.map(function (k) {
      return cellPill(k.label, k.reason, "保留", "pill-todo");
    }).join("") + "</div>" +
    '<button type="button" class="primary-btn" data-sheet-close>知道了</button>');
}

function captureAccountStore() {
  function personal(list) {
    return JSON.parse(JSON.stringify(list.filter(function (x) {
      return (x.scope || "family") === "personal"; })));
  }
  return { records: personal(DB.records), growth: personal(DB.growth),
    photos: personal(DB.photos), milestones: personal(DB.milestones),
    pumping: JSON.parse(JSON.stringify(state.pumping)),
    familyReadonly: state.familyReadonly, adminView: state.adminView,
    role: state.role, sharedMode: state.sharedMode,
    entryOrder: state.entryOrder.slice(),
    showSec: JSON.parse(JSON.stringify(state.showSec)),
    todos: JSON.parse(JSON.stringify(state.todos)),
    reminders: JSON.parse(JSON.stringify(state.reminders)),
    breast: state.breast ? JSON.parse(JSON.stringify(state.breast)) : null,
    backfillDrafts: JSON.parse(JSON.stringify(state.backfillDrafts)),
    photoDrafts: state.photoDrafts
      ? JSON.parse(JSON.stringify(state.photoDrafts)) : null,
    feedMode: state.feedMode, presets: state.presets.slice() };
}

function switchAccount(label) {
  if (label === state.account) { state.loggedIn = true; render(); return; }
  state.accountStores[state.account] = captureAccountStore();
  var store = state.accountStores[label];
  if (!store) {
    store = { records: JSON.parse(JSON.stringify(INITIAL_PERSONAL)),
      growth: [], photos: [], milestones: [], pumping: [],
      familyReadonly: false, adminView: true,
      role: label === "妈妈的微信" ? "妈妈" : "爸爸", sharedMode: "family",
      entryOrder: ["todo", "sleep", "feed", "diaper", "detail", "trend"],
      showSec: { sleep: true, feed: true, diaper: true, todo: true,
        detail: true, trend: true },
      todos: [{ t: "维生素 D", s: "每天 1 滴，喂奶后吃", done: false },
        { t: "趴着玩一会儿", s: "醒着的时候练抬头", done: true }],
      reminders: { feed: true, vitD: true, vaccine: false },
      breast: null, backfillDrafts: {}, photoDrafts: null,
      feedMode: "", presets: [130, 60, 90, 120, 150] };
  }
  DB.records = DB.records.filter(function (r) { return r.scope !== "personal"; })
    .concat(JSON.parse(JSON.stringify(store.records)));
  DB.growth = DB.growth.filter(function (g) { return (g.scope || "family") !== "personal"; })
    .concat(JSON.parse(JSON.stringify(store.growth)));
  DB.photos = DB.photos.filter(function (ph) { return (ph.scope || "family") !== "personal"; })
    .concat(JSON.parse(JSON.stringify(store.photos)));
  DB.milestones = DB.milestones.filter(function (m) {
    return (m.scope || "family") !== "personal"; })
    .concat(JSON.parse(JSON.stringify(store.milestones)));
  state.pumping = JSON.parse(JSON.stringify(store.pumping));
  state.familyReadonly = store.familyReadonly; state.adminView = store.adminView;
  state.role = store.role; state.sharedMode = store.sharedMode;
  state.entryOrder = store.entryOrder.slice();
  state.showSec = JSON.parse(JSON.stringify(store.showSec));
  state.todos = JSON.parse(JSON.stringify(store.todos));
  state.reminders = JSON.parse(JSON.stringify(store.reminders));
  state.breast = store.breast ? JSON.parse(JSON.stringify(store.breast)) : null;
  state.backfillDrafts = JSON.parse(JSON.stringify(store.backfillDrafts || {}));
  state.photoDrafts = store.photoDrafts
    ? JSON.parse(JSON.stringify(store.photoDrafts)) : null;
  state.feedMode = store.feedMode; state.presets = store.presets.slice();
  state.account = label; state.loggedIn = true;
  state.familyPreview = false; state.previewAs = "";
  syncSleepLegacy();
}

function vaultHash(pwd) {
  var h = 5381;
  for (var i = 0; i < pwd.length; i++) h = ((h << 5) + h + pwd.charCodeAt(i)) >>> 0;
  return "h" + h;
}

function shareModeNote() {
  if (state.sharedMode !== "family") return "家人看不到";
  if (state.familyReadonly) return "只读中，不能记";
  if (state.shareRange === "停止共享") return "已停止共享，新记的只存本机，家人看不到";
  if (state.offline) return "断网中，新记的先排队，联网再传";
  return "家人能看到新记的";
}
