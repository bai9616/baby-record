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
  importData() {
    wx.getClipboardData({
      success: res => {
        try {
          const d = JSON.parse(res.data);
          if (!d || !Array.isArray(d.records)) throw new Error("bad");
          wx.showModal({
            title: "导入会覆盖现有记录，确定？",
            success: r => {
              if (!r.confirm) return;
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
