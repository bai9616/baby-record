const S = require("../../utils/store.js");
const M = require("../../utils/remind.js");
const I = require("../../utils/insights.js");
Page({
  data: { tab: "handover", handover: null, buckets: null, reportKind: "day", report: null, reportAnchor: "" },
  onLoad(q) {if(require('../../utils/onboarding').secondary())return; if (q.tab) this.setData({ tab: q.tab }); },
  onShow() {if(require('../../utils/onboarding').secondary())return; this.refresh(); },
  switchTab(e) { this.setData({ tab: e.currentTarget.dataset.tab }); this.refresh(); },
  refresh() {
    const db = S.load(), today = S.todayStr(), now = Date.now();
    const todos = M.todayTodos(db, today);
    const h = I.handover(db, now, todos);
    // 第十轮5：统一待办来源（与记录首页/交接共用），改期后今天不再出现
    const items = M.reminderItems(db, today).map(t => ({ key: t.key, id: t.id || "",
      kind: t.custom ? "custom" : t.vaccine ? "vaccine" : "suggest",
      title: (t.overdue?"已逾期 · ":"")+t.title + (t.custom && t.time ? " " + t.time : ""), date: t.date || today, done: t.done }));
    const lastFeed = h.summary.lastFeed;
    const anchor = this.data.reportAnchor || today;
    const range = I.reportRange(this.data.reportKind, anchor);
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
        summaryText: (h.summary.breastMin && !h.summary.feedMl ? "今日亲喂 "+h.summary.breastMin+" 分钟（" : "今日奶量 " + h.summary.feedMl + " ml（") + h.summary.feedCount + " 次）· 尿布 " +
          h.summary.diaperTotal + " 次 · 睡眠 " + S.fmtDuration(h.summary.sleepMin),
        todos: h.todos.map(t => (t.overdue?"已逾期 · ":"")+t.title)
      },
      buckets: I.reminderBuckets(items, today),
      report: Object.assign({}, rep, {
        sleepText: S.fmtDuration(rep.sleepMin),
        sources: rep.sources.slice(0, 30).map(r => ({ id: r.id, type: r.type, day: I.dayStr(r.ts),
          time: S.fmtTime(r.ts), title: S.recordTitle(r) +
            (r.overlapMin ? "（本期 " + r.overlapMin + " 分钟）" : "") }))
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
  switchReport(e) { this.setData({ reportKind: e.currentTarget.dataset.kind, reportAnchor: S.todayStr() }); this.refresh(); },
  // 第十轮8：历史周期前后翻（不越过今天所在周期）
  shiftPeriod(e) { const dir = +e.currentTarget.dataset.dir;
    const anchor = I.shiftAnchor(this.data.reportKind, this.data.reportAnchor || S.todayStr(), dir);
    if (dir > 0 && I.reportRange(this.data.reportKind, anchor)[0] > S.todayStr()) {
      wx.showToast({ title: "已经是当前周期", icon: "none" }); return; }
    this.setData({ reportAnchor: anchor }); this.refresh(); },
  openSource(e) { const { id, type } = e.currentTarget.dataset;
    if (["feed","sleep","diaper","growth","note"].includes(type))
      wx.navigateTo({ url: "/pages/record/record?type=" + type + "&id=" + encodeURIComponent(id) });
    else wx.showToast({ title: "这类记录在时光页查看", icon: "none" }); }
});
