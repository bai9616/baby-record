const S = require("../../utils/store.js");
const B = require("../../utils/vendor/feeding-backup.js");
const BK = require("../../utils/backup.js");
const C = require("../../utils/cleanup.js");
const feedRows=records=>records.filter(r=>r.type==='feed').map(r=>({...r,ml:r.ml||0,minutes:r.minutes||0,food:r.food||'',note:r.note||''}));
function localRandom(length){
  return new Promise((resolve,reject)=>{
    if(typeof wx.getRandomValues!=='function') return reject(new Error('当前微信不支持安全随机数'));
    wx.getRandomValues({length,success:r=>resolve(new Uint8Array(r.randomValues)),fail:()=>reject(new Error('随机数获取失败'))});
  });
}

// R-012-C 已知缓存白名单：本机目前无其他缓存键，新增临时缓存键时登记到这里才会被清；
// 主数据、待清理队列与未知键一律保留。clearCache(keys) 的 keys 仅供测试注入未来登记表。
const CACHE_KEYS = [];

Page({
  openFamilyFeeding:require('../../utils/feedingPage').openFamilyFeeding,
  ...require('../../utils/stagePage'),
  onFeeding: require('../../utils/feedingPage').handle,
  openBackup(){ if(!this.data.devBackup)return; wx.navigateTo({ url: "/pages/backup/backup" }); },
  data: { devBackup: wx.getAccountInfoSync?.()?.miniProgram?.envVersion === "develop" },
  onShow() {if(require('../../utils/onboarding').secondary())return;
    this.clearingCache = false; // R-012-C 重启/重进页面释放防重入标记
    const db = S.load();
    this.loadStageTools(undefined,db)
    const familyFeeding=require('../../utils/feedingPage').familySelected()
    const ticket=this.feedTicket={}
    if(familyFeeding){
      const auth=require('../../utils/session')
      const token=auth.token()
      auth.request('status').then(h=>{
        if(this.feedTicket!==ticket||token!==auth.token()||!h.scope||!h.write)return
        const box=require('../../utils/sharedLedger').open(h.scope).read()
        this.setData({familyMode:require('../../utils/feeding').view(box,h.scope).mode||''})
      }).catch(()=>{})
    }
    this.setData({familyMode:'',familyFeeding,feeding:!familyFeeding&&db.stage==='born'?require('../../utils/feeding').view(db,'local'):null});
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
    this.loadStageTools(undefined,db)
    wx.showToast({ title: "已保存" });
  },
  clearFeedBackup(){this.setData({feedPassword:'',feedBackup:''});},
  onHide(){this.feedTicket=null;this.stageContext=null;this.setData({stageTools:null});this.clearFeedBackup();},
  async exportFeedBackup(){
    if(this.backupBusy) return; this.backupBusy=true;
    try {
      const records=S.load().records;
      if(records.some(r=>r.type==='feed'&&r.kind==='奶粉'&&!(r.ml>0)))
        throw new Error('有奶量未记录的喂奶，加密喂养备份无法保留该语义，请改用全备份');
      const feedBackup=await B.encryptBackup(feedRows(records),this.data.feedPassword||'',localRandom);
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
  clearCache(keys) {
    // 79 只清已知缓存白名单：主数据、待清理队列与未知键一律保留；
    // 80 重复点击不重复启动/提示。R-012-C 白名单为空（或无可清项）明确提示无缓存，
    // 异常不提示成功，失败/重启失败释放 clearingCache 可重试。
    if (this.clearingCache) return;
    this.clearingCache = true;
    const list = Array.isArray(keys) ? keys : CACHE_KEYS;
    try {
      const info = wx.getStorageInfoSync();
      const targets = (info.keys || []).filter(k => list.includes(k));
      if (!targets.length) {
        this.clearingCache = false;
        wx.showToast({ title: "暂无可清除的缓存，记录和照片保留", icon: "none" });
        return;
      }
      targets.forEach(k => wx.removeStorageSync(k));
    } catch (e) {
      this.clearingCache = false;
      wx.showToast({ title: "清除缓存失败，请重试", icon: "none" });
      return;
    }
    wx.showToast({ title: "缓存已清除", icon: "none" });
    wx.reLaunch({ url: "/pages/journey/journey",
      fail: () => { this.clearingCache = false;
        wx.showToast({ title: "缓存已清除，重启失败，请手动重开", icon: "none" }); } });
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
            let latest;
            try { latest = S.load(); require('../../utils/localScope').clear(); }
            catch(e) { wx.showToast({title:"清除失败，记录和照片保留",icon:"none"}); return; }
            const C = require("../../utils/cleanup.js");
            [...new Set(latest.records.map(r=>r.photoPath).filter(Boolean))].forEach(path=>{
              S.deletePhotoFile(path).then(ok=>{ if(!ok) C.enqueue(path); });
            });
            wx.reLaunch({ url: "/pages/journey/journey" });
          }
        });
      }
    });
  },
  exportData() {
    const db = S.load();
    const photos = BK.photoRefs(db).length;
    wx.setClipboardData({
      data: JSON.stringify(db),
      success: () => wx.showModal({
        title: "轻备份已复制（不含照片）",
        content: "只含文字记录，不含照片" + (photos ? "（本机有 " + photos + " 张照片不在这份备份里）" : "") +
          "。粘贴保存到备忘录或发给自己，换手机时在新手机上「导入」粘贴回来。照片要用全备份。",
        showCancel: false
      }),
      fail: () => wx.showModal({ title: "复制失败", content: "剪贴板写入失败，备份没有生成，请重试。", showCancel: false })
    });
  },
  async exportFull() {
    if (this.backupBusy) return; this.backupBusy = true;
    try {
      const db = S.load();
      const { payload, expected, ok, failed } = await BK.buildFullBackup(db, S.readPhotoBase64);
      const copy = () => new Promise((resolve, reject) =>
        wx.setClipboardData({ data: JSON.stringify(payload), success: resolve, fail: reject }));
      if (failed.length) {
        // 缺图绝不提示完整成功：先告知数量，用户确认才复制不完整备份
        const go = await new Promise(resolve => wx.showModal({
          title: "有照片读不出来",
          content: "应有 " + expected + " 张，成功 " + ok + " 张，失败 " + failed.length +
            " 张。这份备份不完整，恢复时缺的照片找不回。仍要复制这份不完整备份吗？",
          confirmText: "仍要复制", cancelText: "取消",
          success: r => resolve(r.confirm), fail: () => resolve(false)
        }));
        if (!go) return;
        await copy();
        wx.showModal({ title: "已复制（不完整）",
          content: "含 " + ok + "/" + expected + " 张照片，缺 " + failed.length + " 张。建议检查照片后再重新全备份。",
          showCancel: false });
        return;
      }
      await copy();
      wx.showModal({
        title: "全备份已复制到剪贴板",
        content: "含文字和全部 " + ok + " 张照片，文件可能较大。粘贴保存到备忘录或发给自己，换手机时在新手机上「导入」粘贴回来。",
        showCancel: false
      });
    } catch (e) {
      wx.showModal({ title: "全备份失败", content: "剪贴板放不下或写入失败，备份没有生成，请重试或先清理空间。", showCancel: false });
    } finally { this.backupBusy = false; }
  },
  importData() {
    if (this.importBusy) return; // 第五轮：连点不重复弹覆盖确认/重复恢复
    this.importBusy = true;
    wx.getClipboardData({
      success: async res => {
       try {
        let parsed;
        try { parsed = JSON.parse(res.data); }
        catch (e) { wx.showToast({ title: "剪贴板里没有有效的备份", icon: "none" }); return; }
        let v;
        try { v = BK.validateBackup(parsed); }
        catch (e) { wx.showModal({ title: "备份不可用", content: e.message + "。原数据未动。", showCancel: false }); return; }
        if (v.photos !== null && v.missing.length) {
          wx.showModal({ title: "备份缺照片，已取消",
            content: "这份全备份缺失或损坏 " + v.missing.length + " 张照片，恢复会丢照片，已取消。原数据未动。",
            showCancel: false });
          return;
        }
        const cur = S.load();
        const scope = "将用备份覆盖本机现有 " + cur.records.length + " 条记录" +
          (BK.photoRefs(cur).length ? "和 " + BK.photoRefs(cur).length + " 张照片" : "") +
          "，换成备份里的 " + v.db.records.length + " 条记录" +
          (v.photos === null ? "（轻备份不含照片）" : "和 " + v.photoCount + " 张照片") + "。覆盖后不能撤销。";
        // R-010-D 风险排查：覆盖恢复确认期间数据若被并发改动，范围说明已失效，
        // 须中止并重新确认；恢复写入期间再变，commit 前同样拦截，绝不静默覆盖新数据。
        // R-020-D：完整业务状态指纹（记录内容/睡眠起点/宝宝资料/疫苗计划/设置），
        // 数量与 ID 不变但内容被改（90→120mL、计时起点变化）同样中止恢复。
        const fingerprint = d => S.stateFingerprint(d);
        const beforeRestore = fingerprint(cur);
        const go = await new Promise(resolve => wx.showModal({
          title: "导入会覆盖现有记录，确定？", content: scope,
          confirmText: "覆盖恢复", cancelText: "取消",
          success: r => resolve(r.confirm), fail: () => resolve(false)
        }));
        if (!go) return; // 取消：原数据原样保留
        if (fingerprint(S.load()) !== beforeRestore) {
          wx.showModal({ title: "数据已变化，已取消恢复",
            content: "确认期间本机记录有新增或删除，为避免覆盖新数据已取消，请重新导入确认。",
            showCancel: false });
          return;
        }
        try {
          const out = await BK.restoreBackup(parsed, {
            uid: S.uid,
            writePhoto: S.writePhotoBase64,
            // R-020-01 临时文件逐张用 wx.getImageInfo 实际解码，失败/超时不提交、保留原库
            decodeImage: BK.wxImageDecoder(wx),
            commit: db => {
              if (fingerprint(S.load()) !== beforeRestore) throw new Error("恢复期间数据已变化，已取消覆盖");
              require("../../utils/supplementClient").protectRestore(db,S.load())
              S.save(db); // 恢复走同一形状校验，坏库不覆盖原数据
            },
            cleanup: p => S.deletePhotoFile(p)
          });
          this.onShow();
          wx.showModal({ title: "恢复完成",
            content: "已恢复 " + out.records + " 条记录" + (out.photos ? "、" + out.photos + " 张照片" : "") + "。",
            showCancel: false });
        } catch (e) {
          wx.showModal({ title: "恢复失败，原数据未动",
            content: (e && e.message ? e.message : "写入失败") + "。请检查空间后重试。",
            showCancel: false });
        }
       } finally { this.importBusy = false; } // 成功/失败/取消都释放，可重新导入
      },
      fail: () => { this.importBusy = false; wx.showToast({ title: "读不到剪贴板", icon: "none" }); }
    });
  }
});
