const S = require("../../utils/store.js");

Page({
  data: { groups: [] },
  onShow() {
    const db = S.load();
    const sorted = db.records.slice().sort((a, b) => b.ts - a.ts).map(S.decorate);
    const groups = [];
    for (const r of sorted) {
      const g = groups[groups.length - 1];
      if (g && g.day === r.day) g.items.push(r);
      else groups.push({ day: r.day, items: [r] });
    }
    this.setData({ groups });
  },
  editFeed(e) {
    const id=e.currentTarget.dataset.id;
    if(id) wx.navigateTo({url:'/pages/record/record?type=feed&id='+encodeURIComponent(id)});
  },
  preview(e) {
    const path = e.currentTarget.dataset.path;
    if (path) wx.previewImage({ urls: [path] });
  },
  del(e) {
    const id = e.currentTarget.dataset.id;
    wx.showModal({
      title: "删除这条记录？", success: res => {
        if (!res.confirm) return;
        const db = S.load();
        const rec = db.records.find(r => r.id === id);
        if (rec && rec.photoPath) S.deletePhotoFile(rec.photoPath);
        db.records = db.records.filter(r => r.id !== id);
        S.save(db); this.onShow();
      }
    });
  }
});
