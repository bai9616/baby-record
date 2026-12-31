const S = require("../../utils/store.js");

Page({
  openFamilyFeeding:require('../../utils/feedingPage').openFamilyFeeding,
  onFeeding: require('../../utils/feedingPage').handle,
  data: {},
  onShow() {if(require('../../utils/onboarding').secondary())return; this.refresh(); },
  refresh() {
    const db = S.load();
    const familyFeeding=require('../../utils/feedingPage').familySelected()
    this.setData({familyFeeding,feeding:!familyFeeding&&db.stage==='born'?require('../../utils/feeding').view(db,'local'):null});
    const d = { stage: db.stage };
    if (db.stage === "prep") {
      const c = S.cycleInfo(db);
      d.cycle = c ? {
        ovu: S.fmtDate(c.ovu),
        fertile: S.fmtDate(c.fertileStart) + " ～ " + S.fmtDate(c.ovu),
        next: S.fmtDate(c.next), cycleDays: db.cycle
      } : null;
      d.folicDone = !!db.folic[S.todayStr()];
    } else if (db.stage === "preg") {
      d.week = db.due ? S.pregWeek(db) : null;
      d.dueText = db.due ? S.fmtDate(new Date(db.due + "T00:00:00")) : "";
      d.bag = S.BAG_ITEMS.map((name, i) => ({ name, i, done: !!db.checklist["bag" + i] }));
      d.bagDone = d.bag.filter(x => x.done).length;
      d.bagTotal = S.BAG_ITEMS.length;
    } else {
      const t = new Date(); t.setHours(0, 0, 0, 0);
      const tr = db.records.filter(r => r.ts >= t.getTime());
      const feeds = tr.filter(r => r.type === "feed" && r.kind!=="辅食");
      const milk = require('../../utils/feeding').summary(feeds).ml || 0;
      const sleepMin = tr.filter(r => r.type === "sleep").reduce((s, r) => s + (+r.minutes || 0), 0);
      d.today = {
        feeds: feeds.length, milk,
        sleep: Math.floor(sleepMin / 60) + "h" + (sleepMin % 60) + "m",
        diapers: tr.filter(r => r.type === "diaper").length
      };
      if (db.baby.birth) {
        const next = require('../../utils/vaccinePlan').events(db).find(e=>!e.done && e.date>=S.todayStr())
        d.nextVaccine=next?{name:next.name,sub:next.date}:null
      }
      const last = db.records.slice().sort((a, b) => b.ts - a.ts)[0];
      d.last = last ? S.decorate(last) : null;
      if (db.baby.birth) {
        const days = Math.floor((Date.now() - new Date(db.baby.birth + "T00:00:00")) / 864e5);
        const months = Math.floor(days / 30.44);
        d.ageText = "出生第 " + (days + 1) + " 天 · " + months + " 个月 " +
          (days - Math.floor(months * 30.44)) + " 天";
      }
    }
    this.setData(d);
  },
  goVaccine() { wx.navigateTo({ url: "/pages/vaccine/vaccine" }); },
  goRecord(e) {
    wx.navigateTo({ url: "/pages/record/record?type=" + e.currentTarget.dataset.type });
  },
  toggleFolic() {
    const db = S.load(); const t = S.todayStr();
    if (db.folic[t]) delete db.folic[t]; else db.folic[t] = true;
    S.save(db); this.refresh();
  },
  toggleBag(e) {
    const db = S.load();
    const k = "bag" + e.currentTarget.dataset.i;
    db.checklist[k] = !db.checklist[k];
    S.save(db); this.refresh();
  }
});
