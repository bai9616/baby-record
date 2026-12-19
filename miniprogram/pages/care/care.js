const S = require("../../utils/store.js");
const M = require("../../utils/remind.js");
const I = require("../../utils/insights.js");
Page({
  data: { tab: "handover", handover: null, buckets: null, reportKind: "day", report: null },
  onLoad(q) { if (q.tab) this.setData({ tab: q.tab }); },
  onShow() { this.refresh(); },
  switchTab(e) { this.setData({ tab: e.currentTarget.dataset.tab }); this.refresh(); },
  refresh() {
    const db = S.load(), today = S.todayStr(), now = Date.now();
    const todos = M.todayTodos(db, today);
    const h = I.handover(db, now, todos);
    // 提醒中心条目：自定义（每日，含改期 snoozeUntil）+ 疫苗/体检待办映射日期
    const items = [];
    (db.reminders || []).forEach(r => items.push({ key: "custom-" + r.id, id: r.id, kind: "custom",
      title: r.title + (r.time ? " " + r.time : ""), date: r.snoozeUntil && r.snoozeUntil > today ? r.snoozeUntil : today,
      done: !!db.reminderDone[today + "|custom-" + r.id] }));
    todos.filter(t => t.vaccine).forEach(t => items.push({ key: t.key, kind: "vaccine",
      title: t.title, date: t.date, done: t.done }));
    todos.filter(t => !t.vaccine && !t.custom).forEach(t => items.push({ key: t.key, kind: "suggest",
      title: t.title, date: today, done: t.done }));
    const lastFeed = h.summary.lastFeed;
    const range = I.reportRange(this.data.reportKind, today);
    const rep = I.report(db.records, range[0], range[1]);
    this.setData({
      updatedText: S.fmtTime(h.updatedAt),
      handover: {
        feedText: lastFeed ? S.fmtDay(lastFeed.ts) + " " + S.fmtTime(lastFeed.ts) + " · " + S.recordTitle(lastFeed) +
          "（" + h.summary.lastFeedAgoMin + " 分钟前）" : "还没记过喂养",
        diaperText: h.summary.lastDiaper ? S.fmtDay(h.summary.lastDiaper.ts) + " " +
          S.fmtTime(h.summary.lastDiaper.ts) + " · " + h.summary.lastDiaper.kind : "还没记过尿布",
        sleepText: h.sleeping ? "正在睡 · " + S.fmtTime(h.sleeping.since) + " 开始 · 已睡 " + S.fmtDuration(h.sleeping.durMin)
          : "没在计时睡眠 · 今日已睡 " + S.fmtDuration(h.summary.sleepMin),
        summaryText: "今日奶量 " + h.summary.feedMl + " ml（" + h.summary.feedCount + " 次）· 尿布 " +
          h.summary.diaperTotal + " 次 · 睡眠 " + S.fmtDuration(h.summary.sleepMin),
        todos: h.todos.map(t => t.title)
      },
      buckets: I.reminderBuckets(items, today),
      report: Object.assign({}, rep, {
        sleepText: S.fmtDuration(rep.sleepMin),
        sources: rep.sources.slice(0, 30).map(r => ({ id: r.id, day: I.dayStr(r.ts),
          time: S.fmtTime(r.ts), title: S.recordTitle(r) }))
      })
    });
  },
  completeReminder(e) {
    const { key } = e.currentTarget.dataset, today = S.todayStr();
    try { S.commitLatest(db => { db.reminderDone[today + "|" + key] = true; }); }
    catch (err) { wx.showToast({ title: "保存失败，请重试", icon: "none" }); return; }
    this.refresh();
  },
  snoozeReminder(e) {
    const { id } = e.currentTarget.dataset;
    if (!id) { wx.showToast({ title: "这类提醒在疫苗页改期", icon: "none" }); return; }
    const tomorrow = I.addDays(S.todayStr(), 1);
    try { S.commitLatest(db => { const r = (db.reminders || []).find(x => x.id === id); if (r) r.snoozeUntil = tomorrow; }); }
    catch (err) { wx.showToast({ title: "保存失败，请重试", icon: "none" }); return; }
    wx.showToast({ title: "已改到明天", icon: "none" }); this.refresh();
  },
  switchReport(e) { this.setData({ reportKind: e.currentTarget.dataset.kind }); this.refresh(); }
});
