const S = require("../../utils/store.js");
const R = require("../../utils/route.js");
const B = require("../../utils/vendor/feeding-backup.js");
const C = require("../../utils/cleanup.js");
const X = require("../../utils/r045.js");
const I = require("../../utils/insights.js");

Page({
  data: {
    type: "", stage: "", feedKind: "奶粉", diaperKind: "尿", birthMethod: "顺产",
    date: "", time: "", kickCount: 0,
    // R-029-01 浏览站点（时光页传入，非持久当前站）；-1 表示独立记录入口，不限站点
    browseStop: -1, rangeFrom: "", rangeTo: "", sleepEndMax: ""
  },
  // 按浏览站点重算合法范围（阶段范围 ∩ 截至今天）；独立入口返回 null（只拦未来）
  stationRange(db) {
    const stop = this.data.browseStop;
    if (!Number.isInteger(stop) || stop < 0 || stop > 5) return null;
    return R.histRange(db || S.load(), stop);
  },
  // 某日期字段是否落在站内。睡眠结束日允许跨夜到开始次日（合法跨夜睡眠保留），
  // 但开始日必须在站内、结束日不得进未来。
  dateInStation(k, value, db) {
    if (this.data.browseStop < 0) return true; // 独立入口不限站点
    const hist = this.stationRange(db);
    if (!hist) return false; // 浏览站还没到（空区间）：任何日期都不能记
    if (!value) return false;
    if (k === "endDate") {
      const start = this.data.startDate;
      if (value >= hist[0] && value <= hist[1]) return true;
      return !!(start && start >= hist[0] && start <= hist[1] &&
        value === R.addDays(start, 1) && value <= S.todayStr());
    }
    return value >= hist[0] && value <= hist[1];
  },
  stationOk(db) {
    if (this.data.browseStop < 0) return true;
    const d = this.data;
    if (d.type === "sleep") {
      return this.dateInStation("startDate", d.startDate, db) &&
        this.dateInStation("endDate", d.endDate, db);
    }
    return this.dateInStation("date", d.date, db);
  },
  onFeeding: require('../../utils/feedingPage').handle,
  onShow(){if(require('../../utils/onboarding').secondary())return;
    if(this.data.type==='feed'){
      const db=S.load()
      const feeding=require('../../utils/feeding').view(db,'local')
      this.setData({feeding,...(!require('../../utils/feeding').allowFormula(feeding.mode,this.data.originalKind,this.data.feedKind)?{feedKind:'母乳',customMl:'',mlMissing:false}:{})})
    }
  },
  onLoad(q) {if(require('../../utils/onboarding').secondary())return;
    this.unloaded = false;
    this.sleepSaving = false;
    this.submitting = false; // 第五轮：全部保存入口统一防重入，成功后保持锁定只返回一次
    this.feedSaved = false;
    const db = S.load();
    const now = new Date();
    const day = q.day || S.todayStr();
    const historical = day !== S.todayStr();
    const stop = q.stop === undefined || q.stop === "" ? -1 : Number(q.stop);
    const browseStop = Number.isInteger(stop) && stop >= 0 && stop <= 5 ? stop : -1;
    this.setData({ browseStop });
    const hist = this.stationRange(db);
    const today = S.todayStr();
    this.setData({
      type: q.type, stage: db.stage,
      date: day,
      rangeFrom: hist ? hist[0] : "",
      rangeTo: hist ? hist[1] : today,
      // 睡眠结束日选择器上限：站内末日跨夜到次日，但不进未来
      sleepEndMax: hist ? (R.addDays(hist[1], 1) < today ? R.addDays(hist[1], 1) : today) : today,
      // R-029 补录历史日期默认中午，不把当前时刻套到过去那天
      time: historical ? "12:00" : S.pad(now.getHours()) + ":" + S.pad(now.getMinutes())
    });
    const titles = {
      feed: "记录喂奶", sleep: "记录睡眠", diaper: "记录尿布", growth: "记录身高体重",
      note: "记录里程碑", period: "记录经期", checkup: "记录产检", kick: "数胎动",
      birth: db.stage === "prep" ? "怀上了！" : "宝宝出生了！"
    };
    wx.setNavigationBarTitle({ title: titles[q.type] || "记录" });
    this.kickStart = Date.now();
    if(q.type==='sleep'){
      const base = historical ? new Date(day + "T13:00:00") : now;
      const end=new Date(base.getTime()), start=new Date(base.getTime()-3600e3);
      const dstr=t=>t.getFullYear()+'-'+S.pad(t.getMonth()+1)+'-'+S.pad(t.getDate());
      this.setData({startDate:dstr(start),startTime:S.fmtTime(start.getTime()),
        endDate:dstr(end),endTime:S.fmtTime(end.getTime())});
      if(q.id){
        const r=db.records.find(r=>r.id===q.id&&r.type==='sleep');
        if(!r){ wx.showToast({title:'记录不存在',icon:'none'}); return; }
        if(r.startTs&&r.endTs){
          const a=new Date(r.startTs),b=new Date(r.endTs);
          this.setData({editId:r.id,startDate:dstr(a),startTime:S.fmtTime(r.startTs),
            endDate:dstr(b),endTime:S.fmtTime(r.endTs),note:r.note||''});
        } else { // 旧记录只有分钟数：以记录时间为终点往前推，改完变成起止记录
          const b=new Date(r.ts),a=new Date(r.ts-(r.minutes||0)*6e4);
          this.setData({editId:r.id,startDate:dstr(a),startTime:S.fmtTime(a.getTime()),
            endDate:dstr(b),endTime:S.fmtTime(r.ts),note:r.note||''});
        }
      }
      this.sleepDur();
    }
    if(q.id && ['diaper','growth','note'].includes(q.type)){
      const r=db.records.find(r=>r.id===q.id&&r.type===q.type);
      if(!r){ wx.showToast({title:'记录不存在',icon:'none'}); return; }
      const dt=new Date(r.ts);
      this.captureBase(r);
      this.setData({editId:r.id,diaperKind:r.kind||'尿',height:r.height||'',weight:r.weight||'',
        text:r.text||'',note:r.note||'',
        date:dt.getFullYear()+'-'+S.pad(dt.getMonth()+1)+'-'+S.pad(dt.getDate()),time:S.fmtTime(r.ts)});
    }
    if(q.type==='feed'){
      const lastMl=X.lastValidMl(db.records,db), options=X.milkOptions(db,I.feedPresets(db));
      this.setData({ml:lastMl||120,mlOptions:options,mlIndex:Math.max(0,options.indexOf(lastMl||120)),mlMissing:false,customMl:''});
    }
    if(q.id && q.type==='feed'){
      const r=db.records.find(r=>r.id===q.id&&r.type==='feed');
      if(!r){ wx.showToast({title:'记录不存在',icon:'none'}); return; }
      const dt=new Date(r.ts);
      this.captureBase(r);
      this.setData({editId:r.id,originalKind:r.kind||'奶粉',customMl:require('../../utils/drinks').typeOf(r.kind)?String(r.ml):'',feedKind:r.kind||"奶粉",minutes:r.minutes,ml:r.ml,mlMissing:!!r.mlMissing,food:r.food,note:r.note,
        date:dt.getFullYear()+'-'+S.pad(dt.getMonth()+1)+'-'+S.pad(dt.getDate()),time:S.fmtTime(r.ts)});
    }
  },
  // 第十轮2：编辑基线——进入编辑时锁定原记录指纹，保存时最新库已变则冲突中止，
  // 绝不拿旧表单覆盖外部最新数据（如身高60→62后改体重保存把身高覆盖回60）。
  editFingerprint(r) { return r ? S.stableStringify(r) : ""; },
  captureBase(r) { this.editBase = this.editFingerprint(r); },
  baseConflict(cur) { return this.editBase !== undefined && this.editFingerprint(cur) !== this.editBase; },
  onUnload() { this.unloaded = true; },
  // 第六轮保存锁审计：页面已退出时迟到异步回调只落库、不再 navigateBack
  // （否则会误弹上一页）；返回失败提示手动返回且保持锁定，防重复保存。
  goBack() {
    if (this.unloaded) return;
    wx.navigateBack({ fail: () => wx.showToast({ title: '已保存，请手动返回', icon: 'none' }) });
  },
  setSeg(e) {
    const {k,v}=e.currentTarget.dataset
    if(k==='feedKind'&&!require('../../utils/feeding').allowFormula(this.data.feeding?.mode,this.data.originalKind,v))return
    this.setData({[k]:v,...(k==='feedKind'&&v!==this.data.feedKind?{customMl:'',mlMissing:false}:{})})
  },
  mlPick(e){const i=+e.detail.value;this.setData({mlIndex:i,ml:this.data.mlOptions[i],customMl:'',mlMissing:false});},
  mlCustom(e){this.setData({customMl:e.detail.value,mlMissing:false});},
  mlMissingToggle(){this.setData({mlMissing:!this.data.mlMissing});},
  choosePhoto() {
    wx.chooseMedia({ count: 1, mediaType: ["image"], sizeType: ["compressed"],
      success: res => this.setData({ tempPhoto: res.tempFiles[0].tempFilePath }) });
  },
  onInput(e) {
    const k = e.currentTarget.dataset.k;
    this.setData({ [k]: e.detail.value });
    // R-029-01 切换日期当场按浏览站点重算拦截提示；值保留待改回合法日期，保存时再硬拦
    if ((k === "date" || k === "startDate" || k === "endDate") &&
        this.data.browseStop >= 0 && !this.dateInStation(k, e.detail.value)) {
      wx.showToast({ title: "只能记这个阶段内、今天以前的日期", icon: "none" });
    }
    this.sleepDur();
  },
  sleepDur(){
    const d=this.data;
    if(d.type!=='sleep'||!d.startDate||!d.endDate)return;
    const a=new Date(d.startDate+'T'+d.startTime+':00').getTime();
    const b=new Date(d.endDate+'T'+d.endTime+':00').getTime();
    this.setData({sleepText:b>a?'睡了 '+S.fmtDuration((b-a)/6e4):'结束时间要晚于开始时间'});
  },
  kickTap() { this.setData({ kickCount: this.data.kickCount + 1 }); },
  saveFeed(){
    if(this.feedSaved) return true;
    this.feedSaved=true;
    try {
      const d=this.data;
      const input={type:'feed',ts:X.parseDateTime(d.date,d.time),kind:d.feedKind,
        minutes:Number(d.minutes),ml:d.customMl?Number(d.customMl):require('../../utils/drinks').typeOf(d.feedKind)?0:Number(d.ml),
        mlMissing:!!d.mlMissing,food:d.food||'',note:d.note||''};
      let err='';
      S.commitLatest(db=>{
        const old=d.editId&&db.records.find(r=>r.id===d.editId&&r.type==='feed')
        if(d.editId&&!old){err='记录已被删除';return false;}
        const F=require('../../utils/feeding'),mode=F.view(db,'local').mode
        const original=old&&!old.items?(old.kind||'奶粉'):null
        if(!F.allowFormula(mode,original,input.kind)){
          err=mode==='breast'?'纯母乳模式不能补录奶粉，请先切换喂养方式':'请先设置喂养方式';return false
        }
        if(old?.items){err='请从喂养详情编辑本次明细';return false;}
        if(old&&this.baseConflict(old)){err='记录已被修改（冲突），请重新打开再编辑';return false;}
        const v=X.validateCareEntry(input,db.records,Date.now(),d.editId||undefined);
        if(!v.ok){err=v.error;return false;}
        if(old){Object.assign(old,v.record);if(!v.record.mlMissing)delete old.mlMissing;}
        else db.records.push({id:S.uid(),...v.record});
        if(v.record.kind==='奶粉'&&!v.record.mlMissing)db.lastFeedMl=v.record.ml;
      });
      if(err)throw new Error(err);
      this.goBack();
      return true;
    } catch(e){ this.feedSaved=false; wx.showToast({title:e.message||'保存失败',icon:'none'}); return false; }
  },
  // 日记照片副本已创建但未落库时清理：最新库仍引用该文件则绝不删；
  // 删除失败入待清理队列（归属校验在 cleanup 内），不误删、不静默丢弃。
  async cleanupOrphanPhoto(path) {
    if (!path) return;
    if (S.load().records.some(x => x.photoPath === path)) return;
    if (!(await S.deletePhotoFile(path))) C.enqueue(path);
  },
  // 第五轮 P1：保存入口防重入锁。日记(带/不带照片)/喂奶/尿布/生长/胎动/睡眠/
  // 经期/产检/出生共用 submit：处理中再次点击直接忽略；校验失败/保存失败/
  // 取消释放锁可重试；成功保持锁定，navigateBack 只发生一次（onLoad 重置）。
  async submit() {
    if (this.submitting) return false;
    this.submitting = true;
    try {
      const ok = await this.submitInner();
      if (!ok) this.submitting = false;
      return !!ok;
    } catch (e) {
      this.submitting = false;
      wx.showToast({title:'保存失败，输入已保留，请重试',icon:'none'});
      return false;
    }
  },
  async submitInner() {
    const d0 = this.data;
    // R-029-01 最终保存按浏览站点重算范围硬拦站外日期（含喂奶/胎动/睡眠各分支之前）。
    // 独立记录入口（无 stop）不限站点；未来疫苗预约走疫苗页，不在此处。
    if (!this.stationOk()) {
      wx.showToast({title:'只能记这个阶段内、今天以前的日期',icon:'none'}); return;
    }
    // R-029-02 保存时校验：不能记未来日期（睡眠起止同样）
    if (d0.date && d0.date > S.todayStr()) { wx.showToast({title:'不能记未来日期',icon:'none'}); return; }
    if (d0.type !== 'sleep' && d0.date && d0.time && X.parseDateTime(d0.date,d0.time) > Date.now()) {
      wx.showToast({title:'不能记未来时间',icon:'none'}); return; }
    if (d0.type === 'sleep' && ((d0.startDate && d0.startDate > S.todayStr()) || (d0.endDate && d0.endDate > S.todayStr()))) {
      wx.showToast({title:'睡眠不能记到未来',icon:'none'}); return;
    }
    // 第十轮11 核查：出生前限制由浏览站点范围硬拦（stationOk）；独立入口既有规格不限站点，保留兼容。
    if(this.data.type==='feed'){return this.saveFeed();}
    const db = S.load(); const d = this.data;
    const ts = new Date(d.date + "T" + d.time + ":00").getTime();
    if (d.type === "birth" && db.stage === "prep") {
      db.due = d.due || ""; db.stage = "preg";
      db.records.push({ id: S.uid(), type: "note", ts, text: "🎉 怀上了！", note: d.note || "" });
      S.save(db); this.goBack(); return true;
    }
    if (d.type === "kick") {
      // R-029-02 历史补录用所选日期和录入时间落库，不写今天；今天实时数才记用时
      const historical = d.date !== S.todayStr();
      const mins = Math.max(1, Math.round((Date.now() - this.kickStart) / 6e4));
      db.records.push({ id: S.uid(), type: "kick", ts, count: d.kickCount,
        note: historical ? "补录" : "用时约 " + mins + " 分钟" });
      S.save(db); this.goBack(); return true;
    }
    const r = { id: S.uid(), type: d.type, ts, note: d.note || "" };
    if (d.type === "feed") {
      r.kind = d.feedKind;
      r.minutes = +d.minutes || 0; r.ml = +d.ml || 0; r.food = d.food || "";
    }
    if (d.type === "sleep") {
      if (this.sleepSaving) return; // 连点防重复写（01）
      const a=new Date(d.startDate+'T'+d.startTime+':00').getTime();
      const b=new Date(d.endDate+'T'+d.endTime+':00').getTime();
      if(!(b>a)){ wx.showToast({title:'结束时间要晚于开始时间',icon:'none'}); return; }
      // 与已有睡眠部分重叠先提示，不自动合并或删除旧记录；编辑排除自身。
      // R-010-A 确认弹窗期间可能有另一写入（新增/修改/删除）：确认后必须重读最新库再写，
      // 绝不拿弹窗前的旧 db 整表覆盖。编辑对象被改/被删则中止保留对方结果；
      // 冲突集合变化（新增冲突或冲突被改）则按新集合重新确认，冲突被删则直接保存。
      const conflictsOf=lib=>lib.records.filter(x=>x.type==='sleep'&&x.id!==d.editId&&x.startTs&&x.endTs&&a<x.endTs&&b>x.startTs);
      // 进行中睡眠硬拦截：与 sleepingStart 起的区间重叠不允许保存（输入保留在表单）
      const ongoingOverlap=lib=>typeof lib.sleepingStart==='number'&&isFinite(lib.sleepingStart)&&a<Date.now()&&b>lib.sleepingStart;
      if(ongoingOverlap(db)){ wx.showToast({title:'与正在进行的睡眠重叠，请核对时间',icon:'none'}); return; }
      const fingerprint=x=>x?JSON.stringify([x.ts,x.startTs,x.endTs,x.minutes,x.note||'']):'';
      const editBefore=d.editId?fingerprint(db.records.find(x=>x.id===d.editId&&x.type==='sleep')):null;
      this.sleepSaving=true;
      try {
        let lib=db, confirmed=null;
        while (true) {
          const conflicts=conflictsOf(lib);
          const sig=conflicts.map(x=>x.id+'@'+fingerprint(x)).sort().join('|');
          if (!conflicts.length || sig===confirmed) break;
          const go=await new Promise(res=>wx.showModal({title:'与已有睡眠记录重叠',
            content:'这段时间和已有睡眠记录重叠，仍要保存吗？旧记录不会被合并或删除。',
            confirmText:'仍要保存',cancelText:'取消',
            success:r2=>res(r2.confirm),fail:()=>res(false)}));
          if(!go){ this.sleepSaving=false; return; }
          confirmed=sig;
          lib=S.load(); // 确认后重读：期间新增/修改/删除都以最新库为准
          if(ongoingOverlap(lib)){ this.sleepSaving=false; wx.showToast({title:'与正在进行的睡眠重叠，请核对时间',icon:'none'}); return; }
          if (d.editId) {
            const cur=lib.records.find(x=>x.id===d.editId&&x.type==='sleep');
            if (!cur) { this.sleepSaving=false; wx.showToast({title:'记录已被删除',icon:'none'}); return; }
            if (fingerprint(cur)!==editBefore) {
              this.sleepSaving=false;
              wx.showToast({title:'记录已被修改，请重新打开再编辑',icon:'none'}); return;
            }
          }
        }
        r.ts=a; r.startTs=a; r.endTs=b; r.minutes=Math.round((b-a)/6e4);
        if(d.editId){
          const old=lib.records.find(x=>x.id===d.editId&&x.type==='sleep');
          if(!old){ this.sleepSaving=false; wx.showToast({title:'记录已被删除',icon:'none'}); return; }
          Object.assign(old,{ts:a,startTs:a,endTs:b,minutes:r.minutes,note:d.note||''});
          S.save(lib); this.goBack(); return true;
        }
        lib.records.push(r); S.save(lib); this.goBack(); return true;
      } catch(e){ this.sleepSaving=false; wx.showToast({title:'保存失败，请重试',icon:'none'}); return; }
    }
    if (d.type === "diaper") r.kind = d.diaperKind; // 保留旧存储值 尿+便，显示层统一称混合，不迁移历史数据
    if (d.type === "growth") {
      const v = X.validateGrowthEntry("growth", { ts, height: d.height, weight: d.weight, note: d.note });
      if (!v.ok) { wx.showToast({ title: v.error, icon: "none" }); return; }
      r.height = v.record.height; r.weight = v.record.weight;
    }
    if (d.type === "checkup") {
      r.item = d.item || "";
      r.note = [d.text || "", r.note].filter(Boolean).join("；");
    }
    if (d.type === "note") {
      r.text = (d.text || "").trim();
      if (!r.text && !d.tempPhoto && !(d.editId && db.records.find(x=>x.id===d.editId&&x.photoPath))) {
        wx.showToast({ title: "写一句话或选一张照片", icon: "none" }); return; }
      if (d.tempPhoto) {
        // R-010-E：成功/失败/取消/超时/写库失败全部走最新库增量提交。
        // 旧版照片失败 catch 后落到下方用 await 前旧 db 整表保存，
        // 期间并发新增的 90mL 喂奶被覆盖丢失（GPT 已复现）。
        let saved = null, timedOut = false;
        const photoPromise = S.savePhotoFile(d.tempPhoto);
        try {
          let timer;
          saved = await Promise.race([photoPromise,
            new Promise((_, no) => { timer = setTimeout(() => { timedOut = true; no(new Error("timeout")); }, 15000); })])
            .finally(() => clearTimeout(timer));
        } catch (e) {
          wx.showToast({ title: "照片保存失败，只存文字", icon: "none" });
          if (timedOut) photoPromise.then(s2 => this.cleanupOrphanPhoto(s2 && s2.photoPath)).catch(() => {});
        }
        if (saved) { r.photoId = saved.photoId; r.photoPath = saved.photoPath; }
        // 第十轮4：编辑已有日记加/换照片更新原记录，禁止新增重复；
        // 基线冲突中止（新副本清理），换照片成功后旧引用无人用才清理。
        let editState = "ok", oldPhotoPath = "";
        try {
          S.commitLatest(fresh => {
            if (d.editId) {
              const old = fresh.records.find(x => x.id === d.editId && x.type === 'note');
              if (!old) { editState = "gone"; return false; }
              if (this.baseConflict(old)) { editState = "conflict"; return false; }
              oldPhotoPath = old.photoPath || "";
              old.ts = r.ts; old.text = r.text; old.note = r.note;
              if (saved) { old.photoId = saved.photoId; old.photoPath = saved.photoPath; }
            } else fresh.records.push(r);
          });
        } catch (e2) {
          // 文件已创建但写库失败：清理新建副本（已被引用则不删），失败入队
          if (saved) await this.cleanupOrphanPhoto(saved.photoPath);
          wx.showToast({ title: "保存失败，输入已保留，请重试", icon: "none" }); return;
        }
        if (editState !== "ok") {
          if (saved) await this.cleanupOrphanPhoto(saved.photoPath);
          wx.showToast({ title: editState === "gone" ? "记录已被删除" : "记录已被修改（冲突），请重新打开再编辑", icon: "none" });
          return false;
        }
        if (saved && oldPhotoPath && oldPhotoPath !== saved.photoPath) await this.cleanupOrphanPhoto(oldPhotoPath);
        this.goBack(); return true;
      }
    }
    if (d.type === "birth") {
      r.method = d.birthMethod; r.hospital = d.hospital || "";
      db.baby.birth = d.date;
      if ((d.babyName || "").trim()) db.baby.name = d.babyName.trim();
      db.stage = "born";
      const w = +d.weight || 0, h = +d.height || 0;
      if (w || h) db.records.push({ id: S.uid(), type: "growth", ts, height: h, weight: w, note: "出生时" });
    }
    if (d.editId && ['diaper','growth','note'].includes(d.type)) {
      let editState = "ok";
      try { S.commitLatest(fresh => { const old = fresh.records.find(x => x.id === d.editId && x.type === d.type);
        if (!old) { editState = "gone"; return false; }
        if (this.baseConflict(old)) { editState = "conflict"; return false; } // 第十轮2 基线校验
        old.ts = r.ts; old.note = r.note;
        if (d.type === 'diaper') old.kind = r.kind;
        if (d.type === 'growth') { old.height = r.height; old.weight = r.weight; }
        if (d.type === 'note') old.text = r.text; }); }
      catch (e) { wx.showToast({title:'保存失败，输入已保留，请重试',icon:'none'}); return; }
      if (editState !== "ok") { wx.showToast({title: editState === "gone" ? '记录已被删除' : '记录已被修改（冲突），请重新打开再编辑',icon:'none'}); return false; }
      this.goBack(); return true;
    }
    db.records.push(r);
    S.save(db);
    this.goBack();
    return true;
  }
});
