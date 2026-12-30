function dtMs(date, time) {
  var p = String(date).split("-"), t = String(time || "00:00").split(":");
  return new Date(+p[0], +p[1] - 1, +p[2], +t[0] || 0, +t[1] || 0).getTime();
}

function recStartMs(r) { return dtMs(r.date, r.time); }

function recEndMs(r) { return dtMs(r.endDate || r.date, r.endTime || r.time); }

function byId(id) {
  for (var i = 0; i < DB.records.length; i++) {
    if (DB.records[i].id === id) return DB.records[i];
  }
  return null;
}

function scopeRecords(scope, date, type) {
  return DB.records.filter(function (r) {
    return r.scope === scope && (!date || r.date === date) && (!type || r.type === type);
  }).sort(function (a, b) { return recStartMs(a) - recStartMs(b); });
}

function dateMs(d) { var p = String(d).split("-"); return new Date(+p[0], +p[1] - 1, +p[2]).getTime(); }

function addMonthsStr(d, n) {
  var p = String(d).split("-"), dt = new Date(+p[0], +p[1] - 1 + n, +p[2]);
  return dt.getFullYear() + "-" + (dt.getMonth() + 1 < 10 ? "0" : "") + (dt.getMonth() + 1) +
    "-" + (dt.getDate() < 10 ? "0" : "") + dt.getDate();
}

function ageDays(date) { return Math.round((dateMs(date) - dateMs(state.birth)) / 86400000) + 1; }

function fullMonths(date) {
  var m = 0;
  while (addMonthsStr(state.birth, m + 1) <= date) m += 1;
  return m;
}

function ageText(date) {
  var d = ageDays(date);
  if (d < 1) return "出生前 " + (1 - d) + " 天";
  return "出生第 " + d + " 天 · 已满 " + fullMonths(date) + " 个月";
}

function shortDate(d) { return String(d).slice(5); }

function nextVaccine() {
  var best = null;
  state.vaccines.forEach(function (v, i) {
    if (!v.done && (!best || v.plan < best.v.plan)) best = { v: v, i: i };
  });
  return best;
}

function vaccineCardHTML(extra) {
  var nx = nextVaccine();
  if (!nx) return '<button type="button" class="next-card" data-goto="vaccine">' +
    '<div class="next-k">下一针</div><div class="next-t">清单里都登记完了</div>' +
    '<div class="next-s">共 ' + state.vaccines.length + ' 针都已记录' + (extra || "") + "</div></button>";
  var days = Math.round((dateMs(nx.v.plan) - dateMs(TODAY)) / 86400000);
  var when = days > 0 ? "还有 " + days + " 天" : days === 0 ? "就是今天" : "已过计划日 " + (-days) + " 天";
  return '<button type="button" class="next-card" data-vaccine="' + nx.i + '">' +
    '<div class="next-k">下一针</div><div class="next-t">' + nx.v.name + "</div>" +
    '<div class="next-s">' + nx.v.plan + " · " + when + (extra || "") + "</div></button>";
}

function growthLabel(g) {
  return "身高体重 · " + g.height + "cm / " + g.weight + "kg" +
    (g.head ? " · 头围 " + g.head + "cm" : "");
}

function memberNames() { return state.members.slice(); }

function otherMembers() {
  return state.members.filter(function (m) { return m !== "爸爸" && m !== state.role; });
}

function familyTogetherText() {
  var others = otherMembers();
  return others.length ? "和" + others.join("、") + "一起记" : "就你一个人记";
}

function weekDates() {
  var out = [];
  for (var i = 6; i >= 0; i--) {
    var dt = new Date(dateMs(TODAY) - i * 86400000);
    out.push(dt.getFullYear() + "-" + (dt.getMonth() + 1 < 10 ? "0" : "") + (dt.getMonth() + 1) +
      "-" + (dt.getDate() < 10 ? "0" : "") + dt.getDate());
  }
  return out;
}

function weekStats(scope) {
  var st = { feedTotal: 0, feedCount: 0, diaperCount: 0, sleepMin: 0 };
  weekDates().forEach(function (d) {
    var s = summaryOf(scope, d);
    st.feedTotal += s.feedTotal; st.feedCount += s.feedCount;
    st.diaperCount += s.diaperCount; st.sleepMin += s.sleepMin;
  });
  return st;
}

function fmtDur(min) {
  min = Math.round(min);
  var h = Math.floor(min / 60), m = min % 60;
  return h ? h + "时" + (m < 10 ? "0" : "") + m + "分" : m + "分";
}

function fmtDurLong(min) {
  min = Math.round(min);
  var h = Math.floor(min / 60), m = min % 60;
  return h ? h + "小时" + (m ? m + "分" : "") : m + "分钟";
}

function agoText(r) {
  if (!r) return "";
  if (r.date !== TODAY) return r.date + " " + r.time;
  var diff = Math.round((dtMs(TODAY, NOW_TIME) - recStartMs(r)) / 60000);
  if (diff <= 0) return "刚刚";
  if (diff < 60) return diff + "分钟前";
  var h = Math.floor(diff / 60), m = diff % 60;
  return h + "小时" + (m ? m + "分" : "") + "前";
}

function agoShort(r) {
  if (!r) return "";
  if (r.date !== TODAY) return r.date;
  var diff = Math.round((dtMs(TODAY, NOW_TIME) - recStartMs(r)) / 60000);
  if (diff <= 0) return "刚刚";
  if (diff < 60) return diff + "分钟前";
  return Math.floor(diff / 60) + "小时前";
}

function lastFeedLine(scope, date) {
  var lf = summaryOf(scope, date || TODAY).lastFeed;
  if (!lf) return "还没记过喂奶";
  return "上次 " + lf.time + " 喝了 " +
    (lf.kind === "亲喂" ? "亲喂 " + (lf.minutes || 0) + " 分钟" : (lf.amount || 0) + "ml") +
    " · " + agoText(lf);
}

function roAttr() { return canWrite() ? "" : " disabled"; }

function removeRecordById(id) {
  for (var i = 0; i < DB.records.length; i++) {
    if (DB.records[i].id === id) {
      return { rec: DB.records[i], index: i, removed: DB.records.splice(i, 1)[0] };
    }
  }
  return null;
}

function commitAdd(recs, msg) {
  refreshData();
  showUndo(msg, function () {
    recs.forEach(function (r) { removeRecordById(r.id); if (typeof removeLinked === "function") removeLinked(r); });
    refreshData();
  });
}

function parseDT(str, fallbackDate, fallbackTime) {
  var m = String(str || "").match(/(\d{4}-\d{2}-\d{2})[ T]?(\d{1,2}:\d{2})?/);
  if (m) return { date: m[1], time: m[2] || fallbackTime || NOW_TIME };
  var t = String(str || "").match(/(\d{1,2}:\d{2})/);
  return { date: fallbackDate || recDateStr(), time: t ? t[1] : (fallbackTime || NOW_TIME) };
}

function removeLinked(rec) {
  if (rec.growthId) DB.growth = DB.growth.filter(function (g) { return g.id !== rec.growthId; });
  if (rec.milestoneId) {
    var m = DB.milestones.filter(function (x) { return x.id === rec.milestoneId; })[0];
    if (m) { m.done = false; m.date = ""; }
  }
  if (rec.vaccineName) {
    state.vaccines.forEach(function (v) {
      if (v.name === rec.vaccineName) { v.done = false; v.doneDate = ""; v.recordId = ""; }
    });
  }
}

function addGrowthRecord(height, weight, head, date, time) {
  var g = { id: "g" + (++DB.seq), date: date || TODAY, time: time || NOW_TIME,
    height: parseFloat(height) || 0, weight: parseFloat(weight) || 0,
    head: parseFloat(head) || 0, seq: DB.seq,
    scope: state.sharedMode, owner: state.account };
  DB.growth.push(g);
  var rec = addRecord({ type: "other", editType: "身高体重", date: g.date, time: g.time,
    growthId: g.id, label: growthLabel(g),
    extra: { height: String(g.height), weight: String(g.weight), head: String(g.head || "") } });
  return { g: g, rec: rec };
}

function restoreConflicts() {
  if (!state.lastBackup) return 0;
  var snapById = {};
  state.lastBackup.snap.records.forEach(function (r) { snapById[r.id] = r; });
  return DB.records.filter(function (r) {
    var old = snapById[r.id];
    return old && (old.amount !== r.amount || old.kind !== r.kind ||
      old.date !== r.date || old.time !== r.time || old.type !== r.type);
  }).length;
}

function stageHeadline() {
  if (state.stage === "备孕") {
    var cyc = parseInt(state.stageData.cycle, 10) || 28;
    var day = Math.round((dateMs(TODAY) - dateMs(state.stageData.lmp)) / 86400000) + 1;
    return "备孕中 · 周期第 " + Math.max(1, day) + " 天（周期 " + cyc + " 天）";
  }
  if (state.stage === "孕期") {
    var left = Math.round((dateMs(state.stageData.due) - dateMs(TODAY)) / 86400000);
    var gest = 280 - left;
    return "孕 " + Math.floor(gest / 7) + " 周+" + (gest % 7) + " 天 · 预产期 " +
      state.stageData.due + "（还有 " + left + " 天）";
  }
  return ageText(TODAY);
}

function recDateStr() {
  return "2026-" + (state.recMonth < 10 ? "0" : "") + state.recMonth + "-" +
    (state.recDay < 10 ? "0" : "") + state.recDay;
}

function visibleGrowth() { return DB.growth.filter(growthVisible); }

function latestGrowth() {
  var list = visibleGrowth();
  if (!list.length) return null;
  return list.slice().sort(function (a, b) {
    return (a.date + a.time).localeCompare(b.date + b.time) || a.seq - b.seq;
  }).pop();
}

function recordLabel(r) {
  if (r.type === "feed") {
    if (r.items && r.items.length) {
      return "喂奶 · " + r.items.map(function (it) {
        return it.method === "direct" ? "亲喂左" + Math.round((it.leftMs || 0) / 60000) +
          "分右" + Math.round((it.rightMs || 0) / 60000) + "分"
          : (it.method === "bottle" ? "瓶喂 " : "奶粉 ") + (it.ml == null ? "量未知" : it.ml + " ml");
      }).join(" + ");
    }
    if (r.kind === "亲喂") return "喂奶 · 亲喂 " + (r.minutes || 0) + " 分钟" +
      (r.amount ? " + 瓶喂 " + r.amount + " ml" : "");
    return "喂奶 · " + r.kind + " " + (r.amount == null ? "量未知" : r.amount + " ml");
  }
  if (r.type === "diaper") return "尿布 · " + r.kind;
  if (r.type === "sleep") return "睡眠 · 睡到 " + (r.endTime || "");
  return r.label || "记录";
}

function feedMl(r) {
  if (r.items) return r.items.reduce(function (a, it) { return a + (it.ml || 0); }, 0);
  return r.amount || 0;
}

function summaryOf(scope, date) {
  var s = { records: scopeRecords(scope, date), feedTotal: 0, feedCount: 0, feedUnknown: 0,
    diaperCount: 0, sleepMin: 0, sleepCount: 0, lastFeed: null, lastDiaper: null };
  s.records.forEach(function (r) {
    if (r.type === "feed") {
      s.feedTotal += feedMl(r); s.feedCount += 1; s.lastFeed = r;
      if (r.amount == null && !r.items) s.feedUnknown += 1;
    } else if (r.type === "diaper") { s.diaperCount += 1; s.lastDiaper = r; }
    else if (r.type === "sleep") {
      s.sleepMin += Math.max(0, Math.round((recEndMs(r) - recStartMs(r)) / 60000));
      s.sleepCount += 1;
    }
  });
  var timer = sleepTimerFor(scope);
  if (date === TODAY && timer) {
    s.sleepMin += timerMinutes(timer); s.sleepCount += 1;
  }
  return s;
}

function sleepKey(account, scope) { return account + "|" + scope; }

function sleepTimerFor(scope, account) {
  return state.sleepTimers[sleepKey(account || state.account, scope)] || null;
}

function timerMinutes(t) {
  if (!t) return 0;
  return Math.max(0, Math.round((dtMs(TODAY, NOW_TIME) - dtMs(t.startDate, t.start)) / 60000));
}

function ongoingSleepMin() {
  var t = sleepTimerFor(state.sharedMode);
  return t ? timerMinutes(t) : 0;
}

function syncSleepLegacy() {
  var t = sleepTimerFor(state.sharedMode);
  state.sleeping = !!t;
  if (t) {
    state.sleepStart = t.start; state.sleepStartDate = t.startDate;
    state.sleepOwner = t.owner; state.sleepScope = t.scope;
  }
}
