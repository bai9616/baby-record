const S = require("../../utils/store.js");

Page({
  data: {},
  onShow() {
    const db = S.load();
    this.setData({
      stage: db.stage, lmp: db.lmp, cycle: db.cycle, due: db.due,
      name: db.baby.name, birth: db.baby.birth
    });
  },
  setStage(e) {
    const db = S.load();
    db.stage = e.currentTarget.dataset.stage;
    S.save(db); this.onShow();
  },
  onInput(e) { this.setData({ [e.currentTarget.dataset.k]: e.detail.value }); },
  onDate(e) { this.setData({ [e.currentTarget.dataset.k]: e.detail.value }); },
  saveSettings() {
    const db = S.load(); const d = this.data;
    db.lmp = d.lmp || ""; db.cycle = +d.cycle || 28; db.due = d.due || "";
    db.baby.name = (d.name || "").trim(); db.baby.birth = d.birth || "";
    S.save(db);
    wx.showToast({ title: "已保存" });
  },
  exportData() {
    wx.setClipboardData({
      data: JSON.stringify(S.load()),
      success: () => wx.showModal({
        title: "已复制到剪贴板",
        content: "把这段文字粘贴保存到备忘录或发给自己，换手机时在新手机上「导入」粘贴回来即可。",
        showCancel: false
      })
    });
  },
  async exportFull() {
    const db = S.load();
    const photos = {};
    for (const r of db.records) {
      if (r.photoId && r.photoPath) {
        const data = await S.readPhotoBase64(r.photoPath);
        if (data) photos[r.photoId] = data;
      }
    }
    wx.setClipboardData({
      data: JSON.stringify({ db, photos }),
      success: () => wx.showModal({
        title: "全备份已复制到剪贴板",
        content: "含文字和照片，文件可能较大。粘贴保存到备忘录或发给自己，换手机时在新手机上「导入」粘贴回来。",
        showCancel: false
      }),
      fail: () => wx.showToast({ title: "照片太多，剪贴板放不下", icon: "none" })
    });
  },
  importData() {
    wx.getClipboardData({
      success: res => {
        try {
          let d = JSON.parse(res.data);
          const fullPhotos = d && d.db && d.photos ? d.photos : null;
          if (fullPhotos) d = d.db;
          if (!d || !Array.isArray(d.records)) throw new Error("bad");
          wx.showModal({
            title: "导入会覆盖现有记录，确定？",
            success: async r => {
              if (!r.confirm) return;
              if (fullPhotos) {
                for (const rec of d.records) {
                  if (rec.photoId && fullPhotos[rec.photoId]) {
                    rec.photoPath = await S.writePhotoBase64(rec.photoId, fullPhotos[rec.photoId]);
                  }
                }
              }
              wx.setStorageSync("baby-record-v1", d);
              this.onShow();
              wx.showToast({ title: "导入成功" });
            }
          });
        } catch (e) {
          wx.showToast({ title: "剪贴板里没有有效的备份", icon: "none" });
        }
      }
    });
  }
});
