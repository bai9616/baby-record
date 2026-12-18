const S = require("../../utils/store.js");

Page({
  data: { born: false, groups: [], customs: [], checkups: [], editing: null },
  onShow() { this.refresh(); },
  refresh() {
    const db = S.load();
    this.activeDay=getApp().activeDay||S.todayStr();getApp().activeDay=null;
    if (!db.baby.birth) { this.setData({ born: false }); return; }
    const birth = new Date(db.baby.birth + "T00:00:00");
    const now = new Date(); now.setHours(0, 0, 0, 0);
    const groups = [];
    for (const [id, months, name, note] of S.VACCINES) {
      const due = S.addMonths(birth, months);
      const rec = db.vaccines[id];
      let status, color;
      if (rec) { status = "已打"; color = "#4caf7d"; }
      else if (now >= due) { status = "未登记"; color = "#e0a83c"; }
      else if (due - now <= 14 * 864e5) { status = "临近"; color = "#e8836b"; }
      else { status = "未到时间"; color = "#9a7f78"; }
      const label = (months === 0 ? "出生时" : months < 12 ? months + " 月龄" : (months / 12) + " 岁")
        + " · " + S.fmtDate(due);
      const item = {
        id, name, status, color, done: !!rec,
        sub: rec ? rec.date + (rec.place ? " · " + rec.place : "") + (rec.note ? " · " + rec.note : "") : note
      };
      const g = groups[groups.length - 1];
      if (g && g.label === label) g.items.push(item);
      else groups.push({ label, items: [item] });
    }
    const customs = db.customVaccines.map(c => ({
      id: c.id, name: c.name, done: !!c.date,
      sub: (c.date ? "已打 " + c.date : (c.plan ? "计划 " + c.plan : "")) + (c.note ? " · " + c.note : "")
    }));
    const checkups = S.CHECKUP_NODES.map(([id, months, name]) => {
      const rec = db.checkupsDone[id];
      const due = S.addMonths(birth, months);
      return {
        id, name, done: !!rec,
        sub: rec ? rec.date + (rec.note ? " · " + rec.note : "") : S.fmtDate(due),
        status: rec ? "已做" : (now >= due ? "待做" : "未到"),
        color: rec ? "#4caf7d" : (now >= due ? "#e0a83c" : "#9a7f78")
      };
    });
    this.setData({ born: true, groups, customs, checkups, editing: null });
  },
  tapVaccine(e) {
    const db = S.load(); const id = e.currentTarget.dataset.id;
    const v = S.VACCINES.find(x => x[0] === id);
    const rec = db.vaccines[id] || {};
    this.setData({ editing: {
      kind: "vaccine", id, title: "💉 " + v[2],
      date: rec.date || this.activeDay, place: rec.place || "", note: rec.note || "",
      marked: !!db.vaccines[id]
    }});
  },
  tapCustom(e) {
    const db = S.load(); const id = e.currentTarget.dataset.id || "";
    const c = db.customVaccines.find(x => x.id === id) || {};
    this.setData({ editing: {
      kind: "custom", id, title: "💉 " + (id ? "自定义疫苗" : "添加自定义疫苗"),
      name: c.name || "", plan: c.plan || "", date: c.date || "", note: c.note || "",
      marked: !!id
    }});
  },
  tapCheckup(e) {
    const db = S.load(); const id = e.currentTarget.dataset.id;
    const n = S.CHECKUP_NODES.find(x => x[0] === id);
    const rec = db.checkupsDone[id] || {};
    this.setData({ editing: {
      kind: "checkup", id, title: "🩺 " + n[2],
      date: rec.date || this.activeDay, note: rec.note || "",
      marked: !!db.checkupsDone[id]
    }});
  },
  onInput(e) {
    const ed = Object.assign({}, this.data.editing, { [e.currentTarget.dataset.k]: e.detail.value });
    this.setData({ editing: ed });
  },
  cancelEdit() { this.setData({ editing: null }); },
  saveEdit() {
    const db = S.load(); const ed = this.data.editing;
    if (ed.kind === "vaccine") {
      db.vaccines[ed.id] = { date: ed.date || S.todayStr(), place: ed.place, note: ed.note };
    } else if (ed.kind === "checkup") {
      db.checkupsDone[ed.id] = { date: ed.date || S.todayStr(), note: ed.note };
    } else {
      if (!ed.name.trim()) { wx.showToast({ title: "填一下疫苗名称", icon: "none" }); return; }
      const data = { name: ed.name.trim(), plan: ed.plan, date: ed.date, note: ed.note };
      if (ed.id) Object.assign(db.customVaccines.find(x => x.id === ed.id), data);
      else db.customVaccines.push(Object.assign({ id: S.uid() }, data));
    }
    S.save(db); this.refresh();
  },
  unmark() {
    const db = S.load(); const ed = this.data.editing;
    if (ed.kind === "vaccine") delete db.vaccines[ed.id];
    else if (ed.kind === "checkup") delete db.checkupsDone[ed.id];
    else db.customVaccines = db.customVaccines.filter(x => x.id !== ed.id);
    S.save(db); this.refresh();
  }
});
