const S = require("../../utils/store.js");
const B = require("../../utils/vendor/feeding-backup.js");
const feedRows=records=>records.filter(r=>r.type==='feed').map(r=>({...r,ml:r.ml||0,minutes:r.minutes||0,food:r.food||'',note:r.note||''}));
function localRandom(length){
  return new Promise((resolve,reject)=>{
    if(typeof wx.getRandomValues!=='function') return reject(new Error('当前微信不支持安全随机数'));
    wx.getRandomValues({length,success:r=>resolve(new Uint8Array(r.randomValues)),fail:()=>reject(new Error('随机数获取失败'))});
  });
}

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
    db.stop = db.stage==='born'?3:db.stage==='preg'?1:0;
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
  clearFeedBackup(){this.setData({feedPassword:'',feedBackup:''});},
  onHide(){this.clearFeedBackup();},
  async exportFeedBackup(){
    if(this.backupBusy) return; this.backupBusy=true;
    try {
      const feedBackup=await B.encryptBackup(feedRows(S.load().records),this.data.feedPassword||'',localRandom);
      this.setData({feedBackup,feedPassword:''});
      wx.showToast({title:'密文已生成',icon:'none'});
    } catch(e){ wx.showModal({title:'备份失败',content:e.message||'请重试',showCancel:false}); }
    finally{this.backupBusy=false;}
  },
  async importFeedBackup(){
    if(this.backupBusy) return; this.backupBusy=true;
    try {
      const restored=await B.decryptBackup((this.data.feedBackup||'').trim(),this.data.feedPassword||'');
      const confirm=await new Promise((resolve,reject)=>wx.showModal({title:'导入喂养备份',
        content:'合并 '+restored.length+' 条？同编号保留本机记录。',success:r=>resolve(r.confirm),fail:reject}));
      if(!confirm) return;
      const db=S.load(), result=B.mergeFeeds(feedRows(db.records),restored);
      const ids=new Set(db.records.map(r=>r.id));
      const added=result.feeds.filter(r=>!ids.has(r.id)); db.records=db.records.concat(added); S.save(db);
      this.clearFeedBackup();
      wx.showModal({title:'导入完成',content:'新增 '+added.length+' 条，保留本机冲突 '+(result.conflicts+result.added-added.length)+' 条',showCancel:false});
    } catch(e){ wx.showModal({title:'导入失败',content:e.message||'原记录未修改',showCancel:false}); }
    finally{this.backupBusy=false;}
  },
  clearCache() {
    // 只清临时状态：除主数据外的本地存储键全删，记录/照片/阶段保留，相当于重启
    try {
      const info = wx.getStorageInfoSync();
      (info.keys || []).forEach(k => { if (k !== S.KEY) wx.removeStorageSync(k); });
    } catch (e) {}
    wx.showToast({ title: "缓存已清除", icon: "none" });
    wx.reLaunch({ url: "/pages/journey/journey" });
  },
  clearAll() {
    const db = S.load();
    const photos = db.records.filter(r => r.photoPath).length;
    wx.showModal({
      title: "清除全部数据？",
      content: "将删除 " + db.records.length + " 条记录、" + photos + " 张照片和阶段选择，回到首次打开。删前请先做全备份，删完不可恢复。",
      confirmText: "继续", confirmColor: "#d93a2b",
      success: res => {
        if (!res.confirm) return;
        wx.showModal({
          title: "真的全部删除？", content: "这一步不能撤销。", confirmText: "全部删除",
          confirmColor: "#d93a2b",
          success: r2 => {
            if (!r2.confirm) return;
            db.records.forEach(r => { if (r.photoPath) S.deletePhotoFile(r.photoPath); });
            wx.clearStorageSync();
            wx.reLaunch({ url: "/pages/journey/journey" });
          }
        });
      }
    });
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
              for (const rec of d.records) {
                delete rec.photoPath;
                const raw = fullPhotos && fullPhotos[rec.photoId];
                if (typeof raw==='string' && /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(raw)) {
                  rec.photoId=S.uid();
                  rec.photoPath=await S.writePhotoBase64(rec.photoId,raw);
                } else { delete rec.photoId; delete rec.photoHash; }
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
