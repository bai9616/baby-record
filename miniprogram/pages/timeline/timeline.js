const S = require("../../utils/store.js");
const M = require("../../utils/remind.js");
const C = require("../../utils/cleanup.js");
const I = require("../../utils/insights.js");

// 与睡眠共用七个自然日。母乳按时间记录，不将辅食或隐藏的旧奶量计入。
function careWeek(records, days) {
  const rows = days.map(({ day, label }) => ({
    day, label, ml: 0, feeds: 0, minutes: 0, diapers: 0, urine: 0, stool: 0, mixed: 0
  }));
  const byDay = new Map(rows.map(row => [row.day, row]));
  for (const r of records) {
    if (r.type !== "feed" && r.type !== "diaper") continue;
    const row = byDay.get(I.dayStr(r.ts));
    if (!row) continue;
    if (r.type === "feed") {
      if (r.kind === "辅食") continue;
      row.feeds++;
      if (r.kind === "母乳") row.minutes += Number(r.minutes) || 0;
      else row.ml += Number(r.ml) || 0;
    } else {
      row.diapers++;
      if (r.kind === "尿") row.urine++;
      if (r.kind === "便") row.stool++;
      if (r.kind === "混合" || r.kind === "尿+便") row.mixed++;
    }
  }
  const total = {};
  for (const key of ["ml", "feeds", "minutes", "diapers", "urine", "stool", "mixed"]) {
    total[key] = rows.reduce((sum, row) => sum + row[key], 0);
  }
  const maxMl = Math.max(1, ...rows.map(row => row.ml));
  const maxDiapers = Math.max(1, ...rows.map(row => row.diapers));
  for (const row of rows) {
    row.milkPct = Math.round(row.ml / maxMl * 100);
    row.diaperPct = Math.round(row.diapers / maxDiapers * 100);
  }
  return { rows, total };
}

Page({
  switchTrend(e) { this.setData({ trendTab: e.currentTarget.dataset.tab }); },
  openTrend(e) {
    this.setData({ panel: "trend", trendTab: e.currentTarget.dataset.tab }, () => {
      wx.pageScrollTo({ selector: "#week-summary", duration: 200 });
    });
  },
  data: { panel: "", trendTab: "milk", showCustom: false, groups: [], todos: [], selectedDay: "", isToday: true, summary: null,
    feedPresets: I.DEFAULT_FEED_PRESETS, pendingFeed: 0, customFeed: "", editingPresets: false,
    presetText: "", pendingDiaper: "", pendingFeedDay: "", pendingDiaperDay: "", sleepDN: null, sleepTrend: [], quick: [
    { k: "feed", ico: "🍼", label: "喂奶" }, { k: "diaper", ico: "🧷", label: "尿布" },
    { k: "sleep", ico: "😴", label: "睡眠" }, { k: "growth", ico: "📏", label: "身高体重" },
    { k: "note", ico: "⭐", label: "里程碑" }, { k: "vaccine", ico: "💉", label: "疫苗体检" }
  ] },
  togglePanel(e) {
    const key = e.currentTarget.dataset.panel;
    this.setData({ panel: this.data.panel === key ? "" : key });
  },
  toggleCustom() { this.setData({ showCustom: !this.data.showCustom }); },
  onShow() {
    this.refreshSleepTimer();
    const db = S.load(), today = S.todayStr();
    const app = typeof getApp === "function" ? getApp() : null; const selectedDay = (app && app.recordDay) || this.data.selectedDay || today;
    const summary = I.daySummary(db.records, selectedDay, Date.now());
    const sleepTrend = I.sleepTrend(db.records, selectedDay, 7);
    const week = careWeek(db.records, sleepTrend);
    const selected = week.rows[6];
    summary.feedMl = selected.ml;
    summary.feedCount = selected.feeds;
    summary.diaperCounts["混合"] = selected.mixed;
    const dn = I.sleepDayNight(db.records, selectedDay);
    const sorted = db.records.filter(r => r.type !== 'photo').slice().sort((a, b) => b.ts - a.ts).map(S.decorate);
    const groups = [];
    for (const r of sorted) {
      const g = groups[groups.length - 1];
      if (g && g.day === r.day) g.items.push(r);
      else groups.push({ day: r.day, items: [r] });
    }
    const lastFeed = summary.lastFeed;
    const todos = M.todayTodos(db, today);
    this.setData({
      selectedDay, isToday: selectedDay === today, summary,
      feedPresets: I.feedPresets(db),
      sleepDN: { dayText: S.fmtDuration(dn.dayMin), nightText: S.fmtDuration(dn.nightMin) },
      week,
      weekSleep: S.fmtDuration(sleepTrend.reduce((sum, row) => sum + row.totalMin, 0)),
      sleepTrend: sleepTrend.map(x => Object.assign({}, x, { text: S.fmtDuration(x.totalMin) })),
      groups,
      todos, todoCount: todos.filter(t => !t.done).length,
      daySleep: S.fmtDuration(summary.sleepMin),
      sleepToday: S.fmtDuration(S.sleepMinutesOnDay(db.records, today)),
      sleeping: db.sleepingStart ? S.fmtTime(db.sleepingStart) : "",
      sleepingDur: db.sleepingStart ? S.fmtDuration((Date.now() - db.sleepingStart) / 6e4) : "",
      lastFeed: lastFeed ? S.fmtDay(lastFeed.ts) + " " + S.fmtTime(lastFeed.ts) : "还没记过"
    });
  },
  // 02 实时计时：正在睡时每分钟按时间戳重算刷新；隐藏/卸载清理定时器
  refreshSleepTimer() {
    this.clearSleepTimer();
    const db = S.load();
    if (!db.sleepingStart) return;
    this.sleepTimer = setInterval(() => {
      const cur = S.load();
      if (!cur.sleepingStart) { this.clearSleepTimer(); return; }
      this.setData({ sleeping: S.fmtTime(cur.sleepingStart),
        sleepingDur: S.fmtDuration((Date.now() - cur.sleepingStart) / 6e4) });
    }, 60000);
  },
  clearSleepTimer() { if (this.sleepTimer) { clearInterval(this.sleepTimer); this.sleepTimer = null; } },
  onHide() { this.clearSleepTimer(); },
  onUnload() { this.clearSleepTimer(); },
  toggleSleep(e) {
    if (this.data.selectedDay && this.data.selectedDay !== S.todayStr()) {
      wx.showToast({ title: "补录日不能实时计时，回今天再操作", icon: "none" }); return; }
    // R-010-B 按动作和预期状态防重复：按钮带 data-action（用户点时看到的动作），
    // 与当前状态不符的连点直接忽略；无动作参数时用 3 秒内反向连点窗口兜底，
    // 空闲连调两次不生成假记录、已睡连调两次不重入计时。
    const action = e && e.currentTarget && e.currentTarget.dataset ? e.currentTarget.dataset.action : null;
    const db = S.load(), now = Date.now(), last = this.lastSleepToggle;
    if (db.sleepingStart) {
      if (action === "start") return; // 重复开始不重置原起点
      const start = db.sleepingStart;
      if (now <= start) { // 27 起点在未来（时钟回拨）：保留起点并提示，不写 endTs<startTs
        wx.showToast({ title: "开始时间在未来，请检查手机时间，起点已保留", icon: "none" });
        this.onShow(); return;
      }
      if (now - start < 3000) return; // 刚开始就连点第二下：不生成 1 分钟假记录
      db.records.push({ id: S.uid(), type: "sleep", ts: start, startTs: start, endTs: now,
        minutes: Math.max(1, Math.round((now - start) / 6e4)), note: "" });
      db.sleepingStart = null;
      try { S.save(db); } catch (err) {
        // 22 结束写入失败：起点仍在存储里可恢复，提示重试，不误报成功
        wx.showToast({ title: "保存失败，请重试", icon: "none" }); this.onShow(); return;
      }
      this.lastSleepToggle = { action: "end", at: now };
      wx.showToast({ title: "睡了 " + S.fmtDuration((now - start) / 6e4), icon: "none" }); // 写成功后才提示
    } else {
      if (action === "end") return; // 重复醒来：已结束不再生成记录
      if (last && last.action === "end" && now - last.at < 3000) return; // 连点第二下不重入计时
      db.sleepingStart = now;
      try { S.save(db); } catch (err) {
        wx.showToast({ title: "保存失败，请重试", icon: "none" }); this.onShow(); return;
      }
      this.lastSleepToggle = { action: "start", at: now };
      wx.showToast({ title: "开始计时，醒了点「醒了」", icon: "none" }); // 写成功后才提示
    }
    this.onShow();
  },
  openVaccine(e) {
    wx.navigateTo({url:'/pages/vaccine/vaccine?day='+e.currentTarget.dataset.day})
  },
  toggleTodo(e) {
    const db = S.load(), key = S.todayStr() + "|" + e.currentTarget.dataset.key;
    if (db.reminderDone[key]) delete db.reminderDone[key];
    else db.reminderDone[key] = true;
    S.save(db); this.onShow();
  },
  offTodo(e) {
    const { key, id } = e.currentTarget.dataset, db = S.load();
    if (id) db.reminders = db.reminders.filter(r => r.id !== id);
    else db.suggestionOff[key] = true;
    S.save(db); this.onShow();
  },
  addReminder() { this.reminderSaving = false; this.setData({ adding: true, newTitle: "", newTime: "09:00" }); },
  cancelReminder() { this.setData({ adding: false }); },
  onInput(e) { this.setData({ [e.currentTarget.dataset.k]: e.detail.value }); },
  saveReminder() {
    if (this.reminderSaving) return; // 第五轮：连点只新增一条提醒
    const title = (this.data.newTitle || "").trim();
    if (!title) { wx.showToast({ title: "写一下提醒什么", icon: "none" }); return; }
    this.reminderSaving = true;
    try {
      const db = S.load();
      db.reminders.push({ id: S.uid(), title, time: this.data.newTime || "" });
      S.save(db);
    } catch (e) {
      this.reminderSaving = false; // 失败释放，输入保留可重试
      wx.showToast({ title: "保存失败，请重试", icon: "none" }); return;
    }
    this.setData({ adding: false }); this.onShow();
  },

  pickDay(e) { const day = e.detail.value; if (day > S.todayStr()) { wx.showToast({ title: "不能选未来日期", icon: "none" }); return; }
    const app = typeof getApp === "function" ? getApp() : null; if (app) app.recordDay = day; this.setData({ selectedDay: day }); this.onShow(); }, // 第十轮1：切日不清除待确认选择，原始日期保留
  backToday() { const app = typeof getApp === "function" ? getApp() : null; if (app) app.recordDay = S.todayStr(); this.setData({ selectedDay: S.todayStr() }); this.onShow(); },
  // 喂养预设：选择后确认只记一次；保存失败保留选择可重试；切日后仍写回所选日
  chooseFeed(e) { this.setData({ pendingFeed: +e.currentTarget.dataset.ml, customFeed: "", pendingFeedDay: this.data.selectedDay || S.todayStr() }); },
  chooseCustomFeed() { const ml = Math.round(+this.data.customFeed); if (!(ml > 0)) { wx.showToast({ title: "填一下奶量 ml", icon: "none" }); return; } this.setData({ pendingFeed: ml, pendingFeedDay: this.data.selectedDay || S.todayStr() }); },
  cancelFeed() { this.setData({ pendingFeed: 0, customFeed: "", pendingFeedDay: "" }); },
  confirmFeed() {
    if (this.feedSaving || !this.data.pendingFeed) return;
    this.feedSaving = true;
    const day = this.data.pendingFeedDay || this.data.selectedDay || S.todayStr(), ml = this.data.pendingFeed; // 失败切日重试仍写原始日
    const ts = day === S.todayStr() ? Date.now() : new Date(day + "T12:00:00").getTime();
    try { S.commitLatest(db => { db.records.push({ id: S.uid(), type: "feed", ts, kind: "奶粉", ml, minutes: 0, food: "", note: "" }); }); }
    catch (e) { this.feedSaving = false; wx.showToast({ title: "保存失败，选择已保留，请重试", icon: "none" }); return; }
    this.feedSaving = false; this.setData({ pendingFeed: 0, customFeed: "", pendingFeedDay: "" });
    wx.showToast({ title: "已记 " + ml + " ml", icon: "none" }); this.onShow();
  },
  editPresets() { this.setData({ editingPresets: !this.data.editingPresets, presetText: this.data.feedPresets.join(",") }); },
  savePresets() {
    const list = I.feedPresets({ feedPresets: String(this.data.presetText || "").split(/[,，\s]+/).filter(Boolean) });
    try { S.commitLatest(db => { db.feedPresets = list; }); }
    catch (e) { wx.showToast({ title: "保存失败，请重试", icon: "none" }); return; }
    this.setData({ editingPresets: false }); this.onShow();
  },
  resetPresets() { try { S.commitLatest(db => { db.feedPresets = I.DEFAULT_FEED_PRESETS.slice(); }); } catch (e) { wx.showToast({ title: "保存失败，请重试", icon: "none" }); return; }
    this.setData({ editingPresets: false }); this.onShow(); },
  // 尿布快捷：先选可撤回，确认才落库；混合只计一条
  chooseDiaper(e) { this.setData({ pendingDiaper: e.currentTarget.dataset.kind, pendingDiaperDay: this.data.selectedDay || S.todayStr() }); },
  cancelDiaper() { this.setData({ pendingDiaper: "", pendingDiaperDay: "" }); },
  confirmDiaper() {
    if (this.diaperSaving || !this.data.pendingDiaper) return;
    this.diaperSaving = true;
    const day = this.data.pendingDiaperDay || this.data.selectedDay || S.todayStr(), kind = this.data.pendingDiaper;
    const ts = day === S.todayStr() ? Date.now() : new Date(day + "T12:00:00").getTime();
    try { S.commitLatest(db => { db.records.push({ id: S.uid(), type: "diaper", ts, kind, note: "" }); }); }
    catch (e) { this.diaperSaving = false; wx.showToast({ title: "保存失败，选择已保留，请重试", icon: "none" }); return; }
    this.diaperSaving = false; this.setData({ pendingDiaper: "", pendingDiaperDay: "" });
    wx.showToast({ title: "已记尿布 · " + kind, icon: "none" }); this.onShow();
  },
  goModule(e) { wx.navigateTo({ url: e.currentTarget.dataset.url }); },
  goSettings() { wx.navigateTo({ url: "/pages/settings/settings" }); },
  openFeedback() { this.setData({ feedback: true, feedbackText: "" }); },
  closeFeedback() { this.setData({ feedback: false }); },
  copyFeedback() {
    const text = (this.data.feedbackText || "").trim();
    if (!text) { wx.showToast({ title: "写一句话再复制", icon: "none" }); return; }
    wx.setClipboardData({ data: M.feedbackText("记录页", text),
      success: () => { this.setData({ feedback: false });
        wx.showToast({ title: "已复制，粘贴发微信就行", icon: "none" }); },
      fail: () => wx.showToast({ title: "复制失败，请重试", icon: "none" }) }); // 76 失败不误报，弹窗与文本保留可重试
  },
  add(e) {
    const k = e.currentTarget.dataset.k;
    if (k === "vaccine") { getApp().activeDay = S.todayStr(); wx.navigateTo({ url: "/pages/vaccine/vaccine" }); return; }
    wx.navigateTo({ url: "/pages/record/record?type=" + k + "&day=" + (this.data.selectedDay || S.todayStr()) });
  },
  editFeed(e) {
    const id = e.currentTarget.dataset.id;
    if (id) wx.navigateTo({ url: '/pages/record/record?type=feed&id=' + encodeURIComponent(id) });
  },
  editSleep(e) {
    const id = e.currentTarget.dataset.id;
    if (id) wx.navigateTo({ url: '/pages/record/record?type=sleep&id=' + encodeURIComponent(id) });
  },
  editGeneric(e) { const { id, type } = e.currentTarget.dataset;
    if (id) wx.navigateTo({ url: '/pages/record/record?type=' + type + '&id=' + encodeURIComponent(id) }); },
  preview(e) {
    const path = e.currentTarget.dataset.path;
    if (path) wx.previewImage({ urls: [path] });
  },
  del(e) {
    const id = e.currentTarget.dataset.id;
    wx.showModal({
      title: "删除这条记录？", success: res => {
        if (!res.confirm) return;
        // 异常路径：先写库成功再清理文件；写库失败记录与文件都保留可重试；
        // 共用引用不删，删除失败入待清理队列。
        const db = S.load();
        const rec = db.records.find(r => r.id === id);
        db.records = db.records.filter(r => r.id !== id);
        try { S.save(db); } catch (e) {
          wx.showToast({ title: "删除失败，请重试", icon: "none" }); return;
        }
        this.onShow();
        if (rec && rec.photoPath && !db.records.some(r => r.photoPath === rec.photoPath)) {
          S.deletePhotoFile(rec.photoPath).then(ok => { if (!ok) C.enqueue(rec.photoPath); });
        }
      }
    });
  }
});
