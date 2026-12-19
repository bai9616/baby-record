const S = require("../../utils/store.js");
const I = require("../../utils/insights.js");
const PAGE = 12;
Page({
  data: { groups: [], sharedOnly: false, milestoneOnly: false, shown: PAGE,
    keepsake: [], selectedPhoto: "", selectedId: "", monthAge: 0, cardReady: false, footprints: [] },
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
    // 第十轮3：刷新复验已选照片，改私密/被删立即清空失效选择
    const valid = this.data.selectedId ? I.validKeepsake(db.records, this.data.selectedId) : null;
    this.setData({ groups, keepsake, footprints: I.footprints(db.records, db.baby.birth),
      selectedPhoto: valid ? valid.photoPath : "", selectedId: valid ? valid.id : "",
      cardReady: !!valid,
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
  selectPhoto(e) { const v = I.validKeepsake(S.load().records, e.currentTarget.dataset.id);
    if (!v) { this.setData({ selectedPhoto: "", selectedId: "", cardReady: false });
      wx.showToast({ title: "这张已不是家人可见，请重新选择", icon: "none" }); this.refresh(); return; }
    this.setData({ selectedPhoto: v.photoPath, selectedId: v.id, cardReady: true }); },
  previewSelected() { const v = I.validKeepsake(S.load().records, this.data.selectedId);
    if (!v) { this.setData({ selectedPhoto: "", selectedId: "", cardReady: false });
      wx.showToast({ title: "照片已改私密或失效，请重新选择", icon: "none" }); this.refresh(); return; }
    wx.previewImage({ urls: [v.photoPath] }); },
  // 纪念海报：本机 canvas 生成，用户主动保存；卡面不含地点/坐标/故事/元数据。
  // 拒绝相册权限或取消时草稿（已选照片）保留，不自动外发。
  savePoster() {
    // 第十轮3：生成/保存前重新校验可见性，过期照片禁止使用
    const valid = I.validKeepsake(S.load().records, this.data.selectedId);
    if (!valid) { this.setData({ selectedPhoto: "", selectedId: "", cardReady: false });
      wx.showToast({ title: "照片已改私密或失效，请重新选择", icon: "none" }); this.refresh(); return; }
    this.setData({ selectedPhoto: valid.photoPath });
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
