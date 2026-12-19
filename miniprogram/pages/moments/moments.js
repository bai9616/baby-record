const S = require("../../utils/store.js");
const I = require("../../utils/insights.js");
const PAGE = 12;
Page({
  data: { groups: [], sharedOnly: false, milestoneOnly: false, shown: PAGE,
    keepsake: [], selectedPhoto: "", monthAge: 0, cardReady: false },
  onShow() { this.refresh(); },
  refresh() {
    const db = S.load();
    const groups = I.monthGroups(db.records, { sharedOnly: this.data.sharedOnly, milestoneOnly: this.data.milestoneOnly })
      .map(g => Object.assign({}, g, {
        photos: g.photos.slice(0, this.data.shown).map(r => ({ id: r.id, path: r.photoPath, day: I.dayStr(r.ts) })),
        totalPhotos: g.photos.length,
        milestones: g.milestones.map(r => ({ id: r.id, day: I.dayStr(r.ts), title: S.recordTitle(r) }))
      }));
    const keepsake = I.keepsakePhotos(db.records);
    this.setData({ groups, keepsake,
      monthAge: I.ageMonths(db.baby.birth, S.todayStr()) || 0,
      babyName: db.baby.name || "宝宝" });
  },
  toggleShared() { this.setData({ sharedOnly: !this.data.sharedOnly, shown: PAGE }); this.refresh(); },
  toggleMilestone() { this.setData({ milestoneOnly: !this.data.milestoneOnly, shown: PAGE }); this.refresh(); },
  loadMore() { this.setData({ shown: this.data.shown + PAGE }); this.refresh(); },
  preview(e) { const path = e.currentTarget.dataset.path; if (path) wx.previewImage({ urls: [path] }); },
  openMilestone(e) {
    wx.showModal({ title: e.currentTarget.dataset.day, content: e.currentTarget.dataset.title, showCancel: false });
  },
  selectPhoto(e) { this.setData({ selectedPhoto: e.currentTarget.dataset.path, cardReady: true }); },
  // 纪念海报：本机 canvas 生成，用户主动保存；卡面不含地点/坐标/故事/元数据。
  // 拒绝相册权限或取消时草稿（已选照片）保留，不自动外发。
  savePoster() {
    if (!this.data.selectedPhoto) { wx.showToast({ title: "先选一张家人可见照片", icon: "none" }); return; }
    if (this.savingPoster) return;
    this.savingPoster = true;
    const ctx = wx.createCanvasContext("poster", this);
    ctx.setFillStyle("#FFF8EF"); ctx.fillRect(0, 0, 600, 800);
    ctx.setFillStyle("#4A302B"); ctx.setFontSize(44); ctx.setTextAlign("center");
    ctx.fillText(this.data.babyName + " · " + this.data.monthAge + " 月龄", 300, 90);
    ctx.setFontSize(26); ctx.setFillStyle("#795E56");
    ctx.fillText("装下小时光，慢慢长大", 300, 140);
    ctx.drawImage(this.data.selectedPhoto, 60, 180, 480, 480);
    ctx.setFontSize(24); ctx.fillText(S.todayStr(), 300, 730);
    ctx.draw(false, () => {
      wx.canvasToTempFilePath({ canvasId: "poster", success: r => {
        wx.saveImageToPhotosAlbum({ filePath: r.tempFilePath,
          success: () => { this.savingPoster = false; wx.showToast({ title: "已保存到相册", icon: "none" }); },
          fail: () => { this.savingPoster = false;
            wx.showToast({ title: "未保存，草稿还在，可重试或检查相册权限", icon: "none" }); } });
      }, fail: () => { this.savingPoster = false; wx.showToast({ title: "生成失败，草稿还在，请重试", icon: "none" }); } }, this);
    });
  }
});
