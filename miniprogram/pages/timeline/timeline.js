const S = require("../../utils/store.js");
const M = require("../../utils/remind.js");
const C = require("../../utils/cleanup.js");
const I = require("../../utils/insights.js");
const Period=require('../../utils/detailPeriod')
const X = require("../../utils/r045.js");

// 与睡眠共用七个自然日。母乳按时间记录，不将辅食或隐藏的旧奶量计入。
function careWeek(records, days) {
  const rows = days.map(({ day, label }) => ({
    day, label, ml: 0, feeds: 0, minutes: 0, diapers: 0, urine: 0, stool: 0, mixed: 0
  }));
  const byDay = new Map(rows.map(row => [row.day, row]));
  for (const r of records) {
    if (r.type !== "feed" && r.type !== "diaper") continue;
    const row = byDay.get(I.dayStr(r.ts));
    if (!row) continue;
    if (r.type === "feed") {
      if (["辅食","喝水"].includes(r.kind)) continue;
      row.feeds++;
      const feed = require('../../utils/feeding').summary([r]);
      row.minutes += feed.minutes;
      row.ml += feed.ml || 0;
    } else {
      row.diapers++;
      if (r.kind === "尿") row.urine++;
      if (r.kind === "便") row.stool++;
      if (r.kind === "混合" || r.kind === "尿+便") row.mixed++;
    }
  }
  const total = {};
  for (const key of ["ml", "feeds", "minutes", "diapers", "urine", "stool", "mixed"]) {
    total[key] = rows.reduce((sum, row) => sum + row[key], 0);
  }
  const maxMl = Math.max(1, ...rows.map(row => row.ml));
  const maxDiapers = Math.max(1, ...rows.map(row => row.diapers));
  for (const row of rows) {
    row.milkPct = Math.round(row.ml / maxMl * 100);
    row.diaperPct = Math.round(row.diapers / maxDiapers * 100);
  }
  for(const x of rows)x.minutesText=S.fmtDuration(x.minutes)
  return { rows, total,totalMinutesText:S.fmtDuration(total.minutes) };
}

const Quick=require("../../utils/quickOrder.js")
const shared=require('./shared')
Page(shared.bind({
  ...shared.methods,
  ...require('./supp').methods,
  ...Quick.methods,
  ...require('../../utils/stagePage'),
  onFeeding: require('../../utils/feedingPage').handle,
  switchTrend(e) { this.setData({ trendTab: e.currentTarget.dataset.tab }); },
  openTrend(e) {
    this.setData({ panel: "trend", trendTab: e.currentTarget.dataset.tab }, () => {
      wx.pageScrollTo({ selector: "#week-summary", duration: 200 });
    });
  },
  data: { resumeMessage:'pending',periodKeys:['day','week','month','custom'], movingQuick:'', quickStyle:Quick.layout(Quick.defaults), panel: "", trendTab: "milk", showCustom: false, groups: [], todos: [], selectedDay: "", isToday: true, summary: null,
    undo: null, lastFeedMl: null, lastWake: "", detail: null, late: null, batch: null,
    feedPresets: I.DEFAULT_FEED_PRESETS, pendingFeed: 0, customFeed: "", editingPresets: false,
    presetText: "", pendingDiaper: "", pendingFeedDay: "", pendingDiaperDay: "", sleepDN: null, sleepTrend: [], quick: [
    { k: "feed", ico: "🍼", label: "喂奶" }, { k: "diaper", ico: "🧷", label: "尿布" },
    { k: "sleep", ico: "😴", label: "睡眠" }, { k: "growth", ico: "📏", label: "身高体重" },
    { k: "note", ico: "⭐", label: "里程碑" }, { k: "vaccine", ico: "💉", label: "疫苗体检" }
  ] },
  refreshCareSummary(){
    const {records}=this.careData(), day=this.data.selectedDay
    const trend=I.sleepTrend(records,day,7), dn=I.sleepDayNight(records,day)
    const summary=I.daySummary(records,day,Date.now())
    const wake=records.filter(r=>r.type==='sleep'&&r.endTs&&(this.data.isToday||require('../../utils/route').dayOf(r.endTs)===day)).sort((a,b)=>b.endTs-a.endTs)[0]
    let todos=[]
    if(this.data.house?.write&&!require('../../utils/accountMode').gate){
      try{todos=M.todayTodos(S.load(),S.todayStr())}catch(_){}
    }
    const breastText=S.fmtDuration(this.data.summary?.breastMin)
    this.setData({breastText,todos,todoCount:todos.filter(t=>!t.done).length,summary:{...summary,...this.data.summary},
      lastWake:wake?'上次醒来 · '+S.fmtDay(wake.endTs)+' '+S.fmtTime(wake.endTs):'还没记过睡眠',
      sleepDN:{dayText:S.fmtDuration(dn.dayMin),nightText:S.fmtDuration(dn.nightMin)},
      week:careWeek(records,trend),weekSleep:S.fmtDuration(trend.reduce((sum,r)=>sum+r.totalMin,0)),
      sleepTrend:trend.map(r=>({...r,text:S.fmtDuration(r.totalMin)}))})
  },
  careData(pending=false){
    return this.data.sharedMode ? shared.careData(this,pending) : S.load()
  },
  showMilkReview(){
    const r=require('../../utils/careReference').review(this.careData())
    this.setData({milkReview:this.data.milkReview?null:{...r,gapText:S.fmtDuration(r.gap)}})
  },
  toggleExtras() { this.setData({ extras: !(this.data.extras || (this.data.panel && this.data.panel!=='todo')), panel: "" }); },
  togglePanel(e) {
    const key = e.currentTarget.dataset.panel;
    this.setData({ panel: this.data.panel === key ? "" : key });
  },
  toggleCustom() { this.setData({ showCustom: !this.data.showCustom }); },
  onShow(){
    let night=!!this.data.night
    try{night=wx.getStorageSync('tinyjar-record-night-v1')===true}catch(_){}
    if(night!==this.data.night)this.setData({night})
    if(night)this.paintNight(true)
    return require('../../utils/resumeFamily')(this,status=>this.showRecords(status),'timeline')
  },
  async onPullDownRefresh(){
    try{await (this.ledger?this.sharedRefresh():this.onShow())}
    finally{wx.stopPullDownRefresh?.()}
  },
  retryResume(){this.onShow()},
  joinFamily(){
    const auth=require('../../utils/session')
    if(!auth.token())return wx.switchTab({url:'/pages/me/me'})
    wx.navigateTo({url:'/pages/family/family'})
  },
  showRecords(status){
    if(require('../../utils/accountMode').familyOnly){
      if(require('../../utils/onboarding').guard())return
      const auth=require('../../utils/session')
      if(!auth.token()||!auth.selected()){
        shared.hide(this)
        this.clearSleepTimer()
        this.setData({needsFamily:true})
        return
      }
      this.setData({needsFamily:false})
    }
    if(require('../../utils/accountMode').gate){
      const auth=require('../../utils/session')
      if(!auth.token())return wx.switchTab({url:'/pages/me/me'})
      this.setData({labOnly:true})
      auth.select(true)
    }
    this.setData({familyHeadline:require('../../utils/familyHeadline')(status?.baby)})
    if(shared.show(this,status))return
    this.loadQuickOrder();
    if(this.data.milkReview)this.setData({milkReview:null});
    this.refreshSleepTimer();
    const db = S.load(), today = S.todayStr();
    const app = typeof getApp === "function" ? getApp() : null; const selectedDay = (app && app.recordDay) || this.data.selectedDay || today;
    this.loadStageTools(selectedDay,db)
    this.setData({feeding:require('../../utils/feeding').view(db,'local')});
    const summary = I.daySummary(db.records, selectedDay, Date.now());
    const sleepTrend = I.sleepTrend(db.records, selectedDay, 7);
    const week = careWeek(db.records, sleepTrend);
    const selected = week.rows[6];
    const sameDay=ts=>selectedDay===today||require('../../utils/route').dayOf(ts)===selectedDay
    summary.knownMl = selected.ml || null;
    summary.feedMl = selected.ml;
    summary.feedCount = selected.feeds;
    summary.diaperCounts["混合"] = selected.mixed;
    const dn = I.sleepDayNight(db.records, selectedDay);
    const sorted = db.records.filter(r => r.type !== 'photo' && !r.deleted && !r.review && (require('../../utils/route').dayOf(r.ts)===selectedDay||r.type==='sleep'&&r.endTs>Date.parse(selectedDay+'T00:00:00+08:00')&&(r.startTs||r.ts)<Date.parse(selectedDay+'T00:00:00+08:00')+86400000)).slice().sort((a, b) => b.ts - a.ts).map(S.decorate);
    const groups = [];
    for (const r of sorted) {
      const g = groups[groups.length - 1];
      if (g && g.day === r.day) g.items.push(r);
      else groups.push({ day: r.day, items: [r] });
    }
    const lastFeed = summary.lastFeed&&sameDay(summary.lastFeed.ts)?summary.lastFeed:null
    const diaper=db.records.filter(r=>r.type==='diaper'&&sameDay(r.ts)&&!r.deleted&&!r.review).sort((a,b)=>b.ts-a.ts)[0]
    const fmt=require('../../utils/recordDisplay').fmt
    const ago=r=>fmt((Date.now()-r.ts)/60000)+'前'
    const todos = M.todayTodos(db, today);
    const lastSleep = db.records.filter(r => r.type === "sleep" && r.endTs && sameDay(r.endTs)).slice().sort((a, b) => b.endTs - a.endTs)[0];
    this.setData({
      selectedDay, isToday: selectedDay === today, summary,breastText:S.fmtDuration(summary.breastMin),
      repeatFeed:require('../../utils/recordDisplay').repeatOf(lastFeed),lastFeedShort:lastFeed?S.fmtTime(lastFeed.ts)+' · '+S.recordTitle(lastFeed):'未登记',lastDiaperShort:diaper?S.fmtTime(diaper.ts)+' · '+({'尿':'尿湿','便':'便便'}[diaper.kind]||diaper.kind):'未登记',lastSleepShort:lastSleep?S.fmtTime(lastSleep.endTs)+'醒 · '+fmt((lastSleep.endTs-(lastSleep.startTs||lastSleep.ts))/60000):'未登记',lastFeedMl:lastFeed?.kind==='奶粉'&&!lastFeed.mlMissing?Number(lastFeed.ml)||0:0,
      lastDiaper:diaper?.kind||'',lastDiaperText:diaper?S.fmtTime(diaper.ts)+' · '+diaper.kind+' · '+ago(diaper):'暂无',
      lastSleepText:lastSleep?S.fmtTime(lastSleep.endTs)+' · '+ago({ts:lastSleep.endTs}):'暂无',
      feedGap:!lastFeed||summary.feedIntervalMin==null?'':fmt(summary.feedIntervalMin),
      lastWake: db.sleepingStart ? "正在睡 · " + S.fmtTime(db.sleepingStart) + " 入睡"
        : lastSleep ? "上次醒来 · " + S.fmtDay(lastSleep.endTs) + " " + S.fmtTime(lastSleep.endTs) : "还没记过睡眠",
      feedPresets: I.feedPresets(db),
      sleepDN: { dayText: S.fmtDuration(dn.dayMin), nightText: S.fmtDuration(dn.nightMin) },
      week,
      weekSleep: S.fmtDuration(sleepTrend.reduce((sum, row) => sum + row.totalMin, 0)),
      sleepTrend: sleepTrend.map(x => Object.assign({}, x, { text: S.fmtDuration(x.totalMin) })),
      groups,
      todos, todoCount: todos.filter(t => !t.done).length,
      daySleep: S.fmtDuration(summary.sleepMin),
      sleepToday: S.fmtDuration(require('../../utils/liveSleep')(S.sleepMinutesOnDay(db.records,today),db.sleepingStart,today)),
      sleepStartTime:db.sleepingStart?S.fmtTime(db.sleepingStart):"",sleeping: db.sleepingStart ? S.fmtTime(db.sleepingStart) : "",
      sleepingDur: db.sleepingStart ? S.fmtDuration((Date.now() - db.sleepingStart) / 6e4) : "",
      lastFeed: lastFeed ? S.fmtTime(lastFeed.ts) + " · " + S.recordTitle(lastFeed)+" · "+ago(lastFeed) : "还没记过"
    });
    require('./supp').paint(this)
    if (this.data.detail) this.refreshDetail();
  },
  // 02 实时计时：正在睡时每分钟按时间戳重算刷新；隐藏/卸载清理定时器
  refreshSleepTimer() {
    this.clearSleepTimer();
    const db = S.load();
    if (!db.sleepingStart) return;
    this.sleepTimer = setInterval(() => {
      const cur = S.load();
      if (!cur.sleepingStart) { this.clearSleepTimer(); return; }
      const today=S.todayStr()
      this.setData({sleepToday:S.fmtDuration(require('../../utils/liveSleep')(S.sleepMinutesOnDay(cur.records,today),cur.sleepingStart,today)), sleeping: S.fmtTime(cur.sleepingStart),
        sleepingDur: S.fmtDuration((Date.now() - cur.sleepingStart) / 6e4) });
    }, 60000);
  },
  clearSleepTimer() { if (this.sleepTimer) { clearInterval(this.sleepTimer); this.sleepTimer = null; } },
  onPageScroll(e){this.lastTop=e.scrollTop},
  onHide(){
    const s=this.ledger
    this.warm=s?.me&&s.verified&&!s.busy&&s.token===require('../../utils/session').token()?
      {token:s.token,member:s.me.member,role:s.me.role,scope:s.scope,rows:s.rows,cursor:s.cursor,at:s.verified}:null
    if(s?.scope&&s.me&&s.token===require('../../utils/session').token()){
      const {sharedDay,late,batch}=this.data
      this.returnState={token:s.token,scope:s.scope,member:s.me.member,sharedDay,scrollTop:this.lastTop||0,
        late:s.me.write&&late?{...late}:null,
        batch:s.me.write&&batch?{...batch}:null}
    }else this.returnState=null
    if(this.data.night)this.paintNight(false);this.stageContext=null;this.setData({stageTools:null,resumeMessage:'pending',slowResume:false,familyHeadline:'',copyHint:''});this.resumeTicket=null; shared.hide(this); this.cancelQuick(); this.setData({milkReview:null}); this.clearSleepTimer(); },
  onUnload(){this.lateDraft=null;this.returnState=null;if(this.data.night)this.paintNight(false);this.resumeTicket=null; shared.hide(this); this.cancelQuick(); this.clearSleepTimer(); },
  toggleSleep(e) {
    if (this.data.selectedDay && this.data.selectedDay !== S.todayStr()) {
      wx.showToast({ title: "补录日不能实时计时，回今天再操作", icon: "none" }); return; }
    // R-010-B 按动作和预期状态防重复：按钮带 data-action（用户点时看到的动作），
    // 与当前状态不符的连点直接忽略；无动作参数时用 3 秒内反向连点窗口兜底，
    // 空闲连调两次不生成假记录、已睡连调两次不重入计时。
    const action = e && e.currentTarget && e.currentTarget.dataset ? e.currentTarget.dataset.action : null;
    const db = S.load(), now = Date.now(), last = this.lastSleepToggle;
    if (db.sleepingStart) {
      if (action === "start") return; // 重复开始不重置原起点
      const start = db.sleepingStart;
      if (now <= start) { // 27 起点在未来（时钟回拨）：保留起点并提示，不写 endTs<startTs
        wx.showToast({ title: "开始时间在未来，请检查手机时间，起点已保留", icon: "none" });
        this.onShow(); return;
      }
      if (now - start < 3000) return; // 刚开始就连点第二下：不生成 1 分钟假记录
      const sleepId = S.uid();
      db.records.push({ id: sleepId, type: "sleep", ts: start, startTs: start, endTs: now,
        minutes: Math.max(1, Math.round((now - start) / 6e4)), note: "" });
      this.pendingUndo = { kind: "sleep-end", id: sleepId, prevStart: start, label: "睡眠" };
      db.sleepingStart = null;
      try { S.save(db); } catch (err) {
        // 22 结束写入失败：起点仍在存储里可恢复，提示重试，不误报成功
        wx.showToast({ title: "保存失败，请重试", icon: "none" }); this.onShow(); return;
      }
      this.lastSleepToggle = { action: "end", at: now };
      wx.showToast({ title: "睡了 " + S.fmtDuration((now - start) / 6e4), icon: "none" }); // 写成功后才提示
    } else {
      if (action === "end") return; // 重复醒来：已结束不再生成记录
      if (last && last.action === "end" && now - last.at < 3000) return; // 连点第二下不重入计时
      db.sleepingStart = now;
      this.pendingUndo = { kind: "sleep-start", start: now, label: "开始睡" };
      try { S.save(db); } catch (err) {
        wx.showToast({ title: "保存失败，请重试", icon: "none" }); this.onShow(); return;
      }
      this.lastSleepToggle = { action: "start", at: now };
      wx.showToast({ title: "开始计时，醒了点「醒了」", icon: "none" }); // 写成功后才提示
    }
    this.onShow();
    if (this.pendingUndo) { this.setData({ undo: this.pendingUndo }); this.pendingUndo = null; }
  },
  // R-045 快捷撤销：只影响目标记录；目标已被改/删则不误删，提示失效。
  undoLast() {
    const u = this.data.undo; if (!u || this.undoing) return;
    if(this.data.sharedMode){
      if(u.kind==='restore')return shared.restoreDeleted(this,u)
      const row=this.ledger?.rows.get(u.id)
      if(!row||u.kind!=='family'||row.version!==u.version)return this.dismissUndo()
      return this.sharedAction({currentTarget:{dataset:{id:u.id,kind:'undo'}}})
    }
    this.undoing = true;
    try {
      let state = "ok";
      S.commitLatest(db => {
        if(u.kind==='deleted'){
          if(db.records.some(r=>r.id===u.id)){state='changed';return false}
          db.records.push(u.record)
          return
        }
        if (u.kind === "sleep-start") {
          if (db.sleepingStart !== u.start) { state = "gone"; return false; }
          db.sleepingStart = null; return;
        }
        const rec = db.records.find(r => r.id === u.id);
        if (!rec) { state = "gone"; return false; }
        if (u.fingerprint && S.stableStringify(rec) !== u.fingerprint) { state = "changed"; return false; }
        if (u.kind === "sleep-end" && db.sleepingStart && db.sleepingStart !== u.prevStart) {
          state = "changed"; return false; // 已有新睡眠，撤销会丢原区间，中止
        }
        db.records = db.records.filter(r => r.id !== u.id);
        if (u.kind === "sleep-end" && !db.sleepingStart) db.sleepingStart = u.prevStart;
      });
      this.setData({ undo: null });
      wx.showToast({ title: state === "ok" ? "已撤销" : "这条已变化，未撤销", icon: "none" });
      this.onShow();
    } catch (e) { wx.showToast({ title: "撤销失败，请重试", icon: "none" }); }
    finally { this.undoing = false; }
  },
  dismissUndo() { this.setData({ undo: null }); },
  openVaccine(e) {
    wx.navigateTo({url:'/pages/vaccine/vaccine?day='+e.currentTarget.dataset.day})
  },
  editTodo(e){
    if(this.data.sharedMode&&!this.data.house?.write)return
    const id=e.currentTarget.dataset.id, ticket=this.resumeTicket
    const original=S.load().reminders.find(r=>r.id===id)
    if(!original)return
    wx.showModal({title:'编辑待办',editable:true,content:original.title,confirmText:'保存',success:r=>{
      if(!r.confirm||ticket!==this.resumeTicket||this.data.sharedMode&&!this.data.house?.write)return
      const title=(r.content||'').trim()
      if(!title||title.length>60)return wx.showToast({title:'请填写 1 至 60 个字',icon:'none'})
      try{
        S.commitLatest(db=>{
          const row=db.reminders.find(x=>x.id===id)
          if(!row||S.stableStringify(row)!==S.stableStringify(original))throw Error()
          row.title=title
        })
        this.onShow()
      }catch(_){wx.showToast({title:'保存失败，请刷新重试',icon:'none'})}
    }})
  },
  toggleTodo(e) {
    const db = S.load(), key = S.todayStr() + "|" + e.currentTarget.dataset.key;
    if (db.reminderDone[key]) delete db.reminderDone[key];
    else db.reminderDone[key] = true;
    S.save(db); this.onShow();
  },
  offTodo(e) {
    const { key, id } = e.currentTarget.dataset, db = S.load();
    if(id){
      const ticket=this.resumeTicket,original=db.reminders.find(r=>r.id===id)
      if(!original)return
      return wx.showModal({title:'删除这条待办？',content:original.title+' · '+(original.onceDate||original.snoozeUntil||'')+' '+(original.time||''),confirmText:'删除',cancelText:'取消',success:r=>{
        if(!r.confirm||ticket!==this.resumeTicket)return
        try{
          S.commitLatest(latest=>{
            const match=latest.reminders.find(x=>x.id===id)
            if(!match||S.stableStringify(match)!==S.stableStringify(original))throw Error()
            latest.reminders=latest.reminders.filter(x=>x.id!==id)
          })
          this.todoUndo={item:original,owner:require('../../utils/session').token(),local:require('../../utils/localScope').current(),until:Date.now()+60000};this.setData({todoUndoVisible:true})
          this.onShow()
        }catch(_){wx.showToast({title:'删除失败，请重试',icon:'none'})}
      }})
    }
    db.suggestionOff[key] = true;
    S.save(db); this.onShow();
  },
  undoTodo(){
    const u=this.todoUndo
    if(!u||u.until<Date.now()||u.owner!==require('../../utils/session').token()||u.local!==require('../../utils/localScope').current())return
    try{S.commitLatest(db=>{if(db.reminders.some(x=>x.id===u.item.id))throw Error();db.reminders.push(u.item)})
      this.todoUndo=null;this.setData({todoUndoVisible:false});this.onShow()
    }catch(_){wx.showToast({title:'待办已发生变化，未覆盖',icon:'none'})}
  },
  addReminder() { this.reminderSaving = false; this.setData({ adding: true, newTitle: "", newTime: "09:00" }); },
  cancelReminder() { this.setData({ adding: false }); },
  onInput(e) { this.setData({ [e.currentTarget.dataset.k]: e.detail.value }); },
  saveReminder() {
    if (this.reminderSaving) return; // 第五轮：连点只新增一条提醒
    const title = (this.data.newTitle || "").trim();
    if (!title) { wx.showToast({ title: "写一下提醒什么", icon: "none" }); return; }
    this.reminderSaving = true;
    try {
      const db = S.load();
      db.reminders.push({ id: S.uid(), title, time: this.data.newTime || "" });
      S.save(db);
    } catch (e) {
      this.reminderSaving = false; // 失败释放，输入保留可重试
      wx.showToast({ title: "保存失败，请重试", icon: "none" }); return;
    }
    this.setData({ adding: false }); this.onShow();
  },

  pickDay(e) { const day = e.detail.value; if (day > S.todayStr()) { wx.showToast({ title: "不能选未来日期", icon: "none" }); return; }
    const app = typeof getApp === "function" ? getApp() : null; if (app) app.recordDay = day; this.setData({ selectedDay: day }); this.onShow(); }, // 第十轮1：切日不清除待确认选择，原始日期保留
  backToday() { const app = typeof getApp === "function" ? getApp() : null; if (app) app.recordDay = S.todayStr(); this.setData({ selectedDay: S.todayStr() }); this.onShow(); },
  // 喂养预设：选择后确认只记一次；保存失败保留选择可重试；切日后仍写回所选日
  repeatLast(){
    const r=this.data.repeatFeed,mode=this.data.feeding?.mode
    if(!r||!this.data.isToday||this.data.sharedMode&&!this.data.house?.write)return
    if(r.kind==='奶粉'&&(mode==='formula'||mode==='mixed'))return this.chooseFeed({currentTarget:{dataset:{ml:r.amount}}})
    if((r.kind==='母乳'||r.kind==='母乳瓶喂')&&mode==='formula'||r.kind==='水奶'&&mode==='breast')return
    this.openLate({currentTarget:{dataset:{tab:'feed'}}})
    const l=this.data.late
    if(!l)return
    this.setData({late:{...l,feedKind:r.kind,customMl:r.kind==='母乳'?'':String(r.amount),minutes:r.kind==='母乳'?String(r.amount):'',mlMissing:false,error:''}})
  },
  chooseFeed(e) { this.setData({ pendingFeed: +e.currentTarget.dataset.ml, customFeed: "", pendingFeedDay: this.data.selectedDay || S.todayStr() }); },
  chooseCustomFeed() { const ml = Math.round(+this.data.customFeed); if (!(ml > 0)) { wx.showToast({ title: "填一下奶量 ml", icon: "none" }); return; } this.setData({ pendingFeed: ml, pendingFeedDay: this.data.selectedDay || S.todayStr() }); },
  cancelFeed() { this.setData({ pendingFeed: 0, customFeed: "", pendingFeedDay: "" }); },
  confirmFeed() {
    if(this.data.feeding?.mode==="breast")return;
    if (this.feedSaving || !this.data.pendingFeed) return;
    this.feedSaving = true;
    const day = this.data.pendingFeedDay || this.data.selectedDay || S.todayStr(), ml = this.data.pendingFeed; // 失败切日重试仍写原始日
    const ts = day === S.todayStr() ? Date.now() : new Date(day + "T12:00:00").getTime();
    const rec = { id: S.uid(), type: "feed", ts, kind: "奶粉", ml, minutes: 0, food: "", note: "" };
    try { S.commitLatest(db => { db.records.push(rec); db.lastFeedMl = ml; }); }
    catch (e) { this.feedSaving = false; wx.showToast({ title: "保存失败，选择已保留，请重试", icon: "none" }); return; }
    this.feedSaving = false; this.setData({ pendingFeed: 0, customFeed: "", pendingFeedDay: "",
      undo: { kind: "record", id: rec.id, fingerprint: S.stableStringify(rec), label: "喂奶 " + ml + " ml" } });
    wx.showToast({ title: "已记 " + ml + " ml", icon: "none" }); this.onShow();
  },
  editPresets() { this.setData({ editingPresets: !this.data.editingPresets, presetText: this.data.feedPresets.join(",") }); },
  savePresets() {
    const list = I.feedPresets({ feedPresets: String(this.data.presetText || "").split(/[,，\s]+/).filter(Boolean) });
    try { S.commitLatest(db => { db.feedPresets = list; }); }
    catch (e) { wx.showToast({ title: "保存失败，请重试", icon: "none" }); return; }
    this.setData({ editingPresets: false }); if(this.data.sharedMode)shared.render(this);else this.onShow();
  },
  resetPresets() { try { S.commitLatest(db => { db.feedPresets = I.DEFAULT_FEED_PRESETS.slice(); }); } catch (e) { wx.showToast({ title: "保存失败，请重试", icon: "none" }); return; }
    this.setData({ editingPresets: false }); if(this.data.sharedMode)shared.render(this);else this.onShow(); },
  // 尿布快捷：先选可撤回，确认才落库；混合只计一条
  chooseDiaper(e) { this.setData({ pendingDiaper: e.currentTarget.dataset.kind, pendingDiaperDay: this.data.selectedDay || S.todayStr() }); },
  cancelDiaper() { this.setData({ pendingDiaper: "", pendingDiaperDay: "" }); },
  confirmDiaper() {
    if (this.diaperSaving || !this.data.pendingDiaper) return;
    this.diaperSaving = true;
    const day = this.data.pendingDiaperDay || this.data.selectedDay || S.todayStr(), kind = this.data.pendingDiaper;
    const ts = day === S.todayStr() ? Date.now() : new Date(day + "T12:00:00").getTime();
    const rec = { id: S.uid(), type: "diaper", ts, kind: X.normalizeDiaperKind(kind), note: "" };
    try { S.commitLatest(db => { db.records.push(rec); }); }
    catch (e) { this.diaperSaving = false; wx.showToast({ title: "保存失败，选择已保留，请重试", icon: "none" }); return; }
    this.diaperSaving = false; this.setData({ pendingDiaper: "", pendingDiaperDay: "",
      undo: { kind: "record", id: rec.id, fingerprint: S.stableStringify(rec), label: "尿布 · " + rec.kind } });
    wx.showToast({ title: "已记尿布 · " + kind, icon: "none" }); this.onShow();
  },

  // R-045 分类详情：汇总三列点开，自定义跨天起止，只统计交集。
  toggleNight(){
    const night=!this.data.night
    try{wx.setStorageSync('tinyjar-record-night-v1',night)}
    catch(_){wx.showToast({title:'开关未保存，仅本次生效',icon:'none'})}
    this.setData({night})
    this.paintNight(night)
  },
  paintNight(night){
    const backgroundColor=night?'#1E1713':'#FDFBF7'
    wx.setNavigationBarColor?.({frontColor:night?'#ffffff':'#000000',backgroundColor})
    wx.setTabBarStyle?.({backgroundColor,color:night?'#DFD2C6':'#795E56',selectedColor:night?'#FFAB89':'#A44230'})
  },
  quickMilk(e){if(this.data.feeding?.mode==='breast')return;this.saveShortcut('Feed',e)},
  quickChange(e){this.saveShortcut('Diaper',e)},
  saveShortcut(kind,e){
    if(this.data.needsFamily||this.data.familyLoading||this.data.sharedMode&&!this.data.house?.write)return
    if(!this.data.isToday)return this['choose'+kind](e)
    const now=Date.now()
    const key=kind+':'+(e.currentTarget.dataset.ml||e.currentTarget.dataset.kind)
    if(this.lastQuickKey===key&&this.lastQuickAt&&now-this.lastQuickAt<700)return
    this.lastQuickKey=key
    this.lastQuickAt=now
    this['choose'+kind](e)
    this['confirm'+kind]()
  },
  flipChart(){this.setData({'detail.line':!this.data.detail.line})},
  granularity(e){
    if(this.data.detail)this.setData({'detail.gran':e.currentTarget.dataset.gran})
  },
  changePeriod(e){
    const period=e.currentTarget.dataset.period
    const detail=this.data.detail
    if(!detail)return
    const patch=period==='custom'?{period}:Period.range(this.data.selectedDay||S.todayStr(),period)
    this.setData({detail:{...detail,...patch,gran:period==='day'?'hour':'day',line:period==='day'}})
    this.refreshDetail()
  },
  expandRows(){this.setData({detail:{...this.data.detail,expanded:true}});this.refreshDetail()},
  copyRows(){
    const d=this.data.detail
    if(!d||d.error||!d.rows.length)return
    const data=[d.title,d.fromDate+' '+d.fromTime+' — '+d.toDate+' '+d.toTime,...d.rows.map(r=>[r.dayText,r.timeText,r.title,r.sub].filter(Boolean).join(' '))].join('\n')
    const ticket=this.resumeTicket
    wx.setClipboardData({data,showToast:false,success:()=>{
        if(this.resumeTicket!==ticket)return
        const when=d.fromDate+' '+d.fromTime+' 至 '+d.toDate+' '+d.toTime
        this.setData({copyHint:'已复制'+when+'共'+d.rows.length+'条，粘贴到AI助手里就能看规律；以后点这里直接分析，不用复制'})
        clearTimeout(this.copyTimer)
        this.copyTimer=setTimeout(()=>this.setData({copyHint:''}),4200)
      },fail:()=>wx.showToast({title:"复制失败，请重试",icon:"none"})})
  },
  openDetail(e) {
    const type = e.currentTarget.dataset.type;
    const day = this.data.selectedDay || S.todayStr();
    const detail = { period:'day', line:true, type, title: type === "feed" ? "喂奶详情" : type === "diaper" ? "尿布详情" : type==="supp"?"补剂详情":"睡眠详情",
      fromDate: day, fromTime: "00:00", toDate: day, toTime: "23:59", rows: [], stats: null, error: "" };
    this.setData({ detail }); this.refreshDetail();
  },
  switchDetail(e){
    const type=e.currentTarget.dataset.type
    const title={feed:'喂奶详情',diaper:'尿布详情',sleep:'睡眠详情',supp:'补剂详情'}[type]
    if(!title||!this.data.detail)return
    this.setData({detail:{...this.data.detail,type,title,expanded:false}})
    this.refreshDetail()
  },
  closeDetail() { this.setData({ detail: null }); },
  detailInput(e) { const d = { ...this.data.detail, period:'custom',expanded:false,[e.currentTarget.dataset.k]: e.detail.value };
    this.setData({ detail: d }); this.refreshDetail(); },
  refreshDetail() {
    const d = this.data.detail; if (!d) return;
    const from = X.parseDateTime(d.fromDate, d.fromTime);
    let to = X.parseDateTime(d.toDate, d.toTime);
    if (!isFinite(from) || !isFinite(to) || to < from) {
      this.setData({ detail: { ...d, rows: [], visibleRows:[], trend:[], stats: null, error: "起止时间不对，结束要晚于开始" } }); return;
    }
    to += 6e4; // 结束分钟含整分钟
    const plot=require('../../utils/carePlot')
    if(d.type==='supp'){
      const data=require('./supp').detail(this,d,from,to)
      this.setData({detail:{...d,...data,plot:plot(data.rows,d.type,from,to,d.period)}})
      return
    }
    const care=this.careData()
    const out = X.categoryDetail(care.records, d.type, from, to);
    // Render the running interval without creating a saved sleep record.
    if(d.type==='sleep'&&care.sleepingStart){
      const startTs=Math.max(from,care.sleepingStart)
      const endTs=Math.min(to,this.data.sharedMode?shared.clock(this):Date.now())
      if(endTs>startTs){
        const minutes=Math.floor((endTs-startTs)/60000)
        out.rows.unshift({id:'live-sleep',live:true,ts:startTs,startTs,endTs,durationMin:minutes,clippedMin:minutes,awakeBeforeMin:null})
        out.stats.count++
        out.stats.sleepMin+=minutes
      }
    }
    const rows = out.rows.map(r => ({ ...r, ...(this.data.sharedMode?shared.detailInfo(this,r.id):{}),
      dayText: S.fmtDay(r.ts), timeText: S.fmtTime(r.ts),
      title: r.live ? S.fmtTime(r.startTs)+" · 睡眠计时中 · "+S.fmtDuration(r.clippedMin) : r.items ? S.recordTitle({...r,type:"feed"}) : d.type === "feed" ? (r.kind === "母乳" ? "母乳 " + S.fmtDuration(r.minutes)
          : require("../../utils/drinks").typeOf(r.kind) ? S.recordTitle({...r,type:"feed"}) : r.kind === "辅食" ? "辅食 " + r.food : r.mlMissing ? "奶粉 · 奶量未记录" : "奶粉 " + r.ml + " ml")
        : d.type === "diaper" ? "尿布 · " + r.kind
        : S.fmtTime(r.startTs) + "–" + S.fmtTime(r.endTs) + " · 睡了 " + S.fmtDuration(r.durationMin) +
          (r.clippedMin !== r.durationMin ? "（本段 " + S.fmtDuration(r.clippedMin) + "）" : ""),
      sub: d.type === "feed" && r.intervalMin !== null ? "距上次 " + S.fmtDuration(r.intervalMin)
        : d.type === "sleep" && r.awakeBeforeMin !== null ? "睡前清醒 " + S.fmtDuration(r.awakeBeforeMin) : "" }));
    const chronological=rows.slice().sort((a,b)=>a.ts-b.ts)
    const water=rows.filter(x=>x.kind==='喝水')
    this.setData({ detail: { ...d, waterMl:water.reduce((sum,x)=>sum+(Number(x.ml)||0),0),waterCount:water.length,plot:plot(rows,d.type,from,to,d.period),graph:Period.graph(rows,d.type,from,to),rows, visibleRows:d.expanded?chronological:chronological.slice(0,10),trend:d.period==='day'?[]:Period.trend(this.careData().records,d.type,from,to),stats: {...out.stats,breastText:S.fmtDuration(out.stats.breastMin),sleepText:S.fmtDuration(out.stats.sleepMin)}, error: "" } });
  },
  editDetail(e) { if(this.data.detail?.type==="supp")return this.editSup(e); const { id } = e.currentTarget.dataset;
    if(this.data.sharedMode)return shared.changeDetail(this,id,"edit");
    const r=S.load().records.find(x=>x.id===id)
    if(r?.items){
      this.feedingBase=JSON.stringify(r)
      return this.setData({detail:null,feedingEdit:{id,ts:r.ts,items:r.items}})
    }
    wx.navigateTo({ url: "/pages/record/record?type=" + this.data.detail.type + "&id=" + encodeURIComponent(id) }); },
  delDetail(e) { if(this.data.detail?.type==="supp")return this.deleteSup(e); if(this.data.sharedMode)return shared.changeDetail(this,e.currentTarget.dataset.id,"undo"); this.del(e); },
  // R-045 补录弹窗：喂奶/尿布/睡眠切换，保存与保存并继续，失败保留输入。
  openDrink(e){
    if(this.data.sharedMode&&!this.data.house?.write)return
    this.openLate({currentTarget:{dataset:{tab:'feed'}}})
    this.lateSeg(e)
  },
  openLate(e) {
    const draft=this.lateDraft
    this.lateDraft=null
    if(draft&&draft.scope===this.ledger?.scope&&draft.token===require('../../utils/session').token()&&draft.owner===require('../../utils/localScope').current()&&(!this.data.sharedMode||this.data.house?.write)&&draft.form.date===this.data.selectedDay&&(!e?.currentTarget?.dataset?.tab||e.currentTarget.dataset.tab===draft.form.tab)&&require('../../utils/feeding').allowFormula(this.data.feeding?.mode,null,draft.form.feedKind)&&!(this.data.feeding?.mode==='formula'&&['母乳','母乳瓶喂'].includes(draft.form.feedKind))){
      this.setData({late:draft.form})
      return
    }
    const tab = (e && e.currentTarget && e.currentTarget.dataset.tab) || "feed";
    const db = this.careData(), day = this.data.selectedDay || S.todayStr();
    const now = new Date();
    const lastMl = X.lastValidMl(db.records, db);
    const options = X.milkOptions(db, I.feedPresets(db));
    this.setData({ late: { tab, date: day, time: day === S.todayStr() ? S.fmtTime(now.getTime()) : "12:00",
      feedKind: ['formula','mixed'].includes(this.data.feeding?.mode)?"奶粉":"母乳", ml: lastMl || 120, mlOptions: options, mlIndex: Math.max(0, options.indexOf(lastMl || 120)),
      customMl: "", mlMissing: false, minutes: "", food: "", diaperKind: X.normalizeDiaperKind(db.records.filter(r=>r.type==="diaper").sort((a,b)=>b.ts-a.ts)[0]?.kind||"尿"),
      startDate: day, startTime: "12:00", endDate: day, endTime: "13:00", note: "", error: "", savedMsg: "" } });
  },
  backfillGrowth(e){
    const {late,sharedMode,house}=this.data
    if(!late||late.editId||sharedMode&&(!house?.write||!this.ledger?.scope))return
    const kind=e.currentTarget.dataset.kind
    if(['growth','diary'].includes(kind))this.setData({late:{...late,tab:kind,error:'',savedMsg:''}})
  },
  closeLate() {
    const {late}=this.data
    if(late&&!late.editId)this.lateDraft={form:late,scope:this.ledger?.scope,token:require('../../utils/session').token(),owner:require('../../utils/localScope').current()}
    this.setData({late:null})
  },
  lateTab(e) { this.setData({ late: { ...this.data.late, tab: e.currentTarget.dataset.tab, error: "" } }); },
  toggleLateNote(){const l=this.data.late;if(l)this.setData({late:{...l,noteOpen:!(l.noteOpen===true||l.noteOpen!==false&&l.note)}})},
  lateInput(e) { this.setData({ late: { ...this.data.late, [e.currentTarget.dataset.k]: e.detail.value, error: "" } }); },
  lateSeg(e) { const {k,v}=e.currentTarget.dataset;
    if(!this.data.late)return
    if(k==='feedKind'&&!require('../../utils/feeding').allowFormula(this.data.feeding?.mode,this.data.late.originalKind,v))return
    if(k==='feedKind'&&this.data.feeding?.mode==='formula'&&['母乳','母乳瓶喂'].includes(v)&&this.data.late.feedKind!==v)return
     if(k==="feedKind"&&v!==this.data.late.feedKind){this.setData({late:{...this.data.late,feedKind:v,customMl:"",mlMissing:false,error:""}});return} this.setData({ late: { ...this.data.late, [e.currentTarget.dataset.k]: e.currentTarget.dataset.v, error: "" } }); },
  lateMlPick(e) { const i = +e.detail.value, late = this.data.late;
    this.setData({ late: { ...late, mlIndex: i, ml: late.mlOptions[i], customMl: "", mlMissing: false, error: "" } }); },
  lateCustomMl(e) { this.setData({ late: { ...this.data.late, customMl: e.detail.value, mlMissing: false, error: "" } }); },
  lateMissing() { this.setData({ late: { ...this.data.late, mlMissing: !this.data.late.mlMissing, error: "" } }); },
  async saveSize(late,keep){
    const {date,time}=late,ts=X.parseDateTime(date,time)
    const height=String(late.height||'').trim(),weight=String(late.weight||'').trim()
    const fail=error=>{if(this.data.late===late)this.setData({late:{...late,error}})}
    if(!Number.isFinite(ts)||ts>Date.now())return fail('请核对补录日期')
    const diary=late.tab==='diary',body=String(late.diary||'').trim()
    if(diary&&(!body||body.length>300))return fail('请填写 1 至 300 字的日记')
    if(!diary&&(!height&&!weight||[height,weight].some(v=>v&&(!/^\d{1,3}(?:\.\d{1,2})?$/.test(v)||+v<=0))))return fail('请核对身高或体重')
    this.lateSaving=true
    try{
      const text=diary?body:[height&&height+' cm',weight&&weight+' kg'].filter(Boolean).join(' · ')
      if(this.data.sharedMode){
        const s=this.ledger,auth=require('../../utils/session')
        if(!s?.me?.write||s.token!==auth.token()||!s.scope)return fail('请重新核对家庭授权')
        const key=JSON.stringify([s.scope,late.tab,ts,text])
        if(this.sizeOp?.key!==key)this.sizeOp={key,id:Date.now().toString(36)+'_'+Math.random().toString(36).slice(2)}
        const stop=require('../../utils/route').current(S.load())
        await auth.request('postMoment',{scope:s.scope,confirm:true,stage:stop<0?3:stop,day:date,time,kind:late.tab,text,photo:'',opId:this.sizeOp.id})
        this.sizeOp=null
        if(this.ledger!==s||s.token!==auth.token())return
      }else S.commitLatest(db=>db.records.push(diary?{id:S.uid(),type:'note',family:false,text,ts}:{id:S.uid(),type:'growth',height,weight,text,ts}))
      if(this.data.late===late)this.setData({late:keep?{...late,diary:'',height:'',weight:'',error:'',savedMsg:'已保存'}:null})
    }catch(err){fail(err.message||'保存失败，请重试')}finally{this.lateSaving=false}
  },
  saveLate(e) {
    const keep = !!(e && e.currentTarget && e.currentTarget.dataset.keep);
    if (this.lateSaving || !this.data.late) return;
    const late = this.data.late;
    if(late.tab==='supp')return require('./supp').save(this,late,keep)
    if(['growth','diary'].includes(late.tab))return this.saveSize(late,keep)
    let input;
    if (late.tab === "sleep") input = { type: "sleep",
      startTs: X.parseDateTime(late.startDate, late.startTime), endTs: X.parseDateTime(late.endDate, late.endTime), note: late.note };
    else if (late.tab === "diaper") input = { type: "diaper", ts: X.parseDateTime(late.date, late.time), kind: late.diaperKind, note: late.note };
    else input = { type: "feed", ts: X.parseDateTime(late.date, late.time), kind: late.feedKind,
      ml: late.customMl ? Number(late.customMl) : require("../../utils/drinks").typeOf(late.feedKind)?0:late.ml, mlMissing: late.mlMissing,
      minutes: Number(late.minutes), food: late.food, note: late.note };
    if(input.type==='feed'&&!late.editId&&!require('../../utils/feeding').allowFormula(this.data.feeding?.mode,null,input.kind)){
      this.setData({late:{...late,error:'请先设置或切换喂养方式'}});return
    }
    let firstDb;
    try { firstDb=this.careData(true); }
    catch (_) { this.setData({late:{...late,error:"记录读取失败，已保留填写内容，请先核对存储"}}); return; }
    const first = X.validateCareEntry(input, firstDb.records, Date.now(), late.editId, { sleepingStart: firstDb.sleepingStart });
    if (!first.ok) { this.setData({ late: { ...late, error: first.error, savedMsg: "" } }); return; }
    if(this.data.sharedMode)return shared.saveCare(this,first.record,keep);
    this.lateSaving = true;
    const rec = { id: S.uid(), ...first.record };
    try {
      let err = "";
      S.commitLatest(db => {
        if(rec.type==='feed'&&!require('../../utils/feeding').allowFormula(require('../../utils/feeding').view(db,'local').mode,null,rec.kind)){
          err='喂养方式已变化，请重新打开补录';return false
        }
        const again = X.validateCareEntry(input, db.records, Date.now(), undefined, { sleepingStart: db.sleepingStart }); // 最新库复验重复/重叠（含进行中睡眠）
        if (!again.ok) { err = again.error; return false; }
        db.records.push(rec);
        if (rec.type === "feed" && rec.kind === "奶粉" && !rec.mlMissing) db.lastFeedMl = rec.ml;
      });
      if (err) { this.setData({ late: { ...late, error: err, savedMsg: "" } }); return; }
    } catch (err2) {
      this.setData({ late: { ...late, error: "保存失败，输入已保留，请重试", savedMsg: "" } }); return;
    } finally { this.lateSaving = false; }
    const undo = { kind: "record", id: rec.id, fingerprint: S.stableStringify(rec), label: "补录" };
    if (keep) {
      // 保存并继续：保留类型/方式/奶量与日期，提示核对下一条时间（重复会被拦截）
      this.setData({ undo, late: { ...late, error: "", savedMsg: "已保存，请核对下一条时间再保存" } });
      wx.showToast({ title: "已保存，请核对下一条时间", icon: "none" });
    } else {
      this.setData({ late: null, undo });
      wx.showToast({ title: "已保存补录", icon: "none" });
    }
    this.onShow();
    if (keep) this.setData({ undo, late: { ...late, error: "", savedMsg: "已保存，请核对下一条时间再保存" } });
  },
  // R-045 手动批量补录（非截图识别）：预览勾选、跨日追加、逐行错误、去重、防重复导入。
  openBatchFromLate(){ if(!this.data.late||this.data.late.editId||this.data.sharedMode&&!this.data.house?.write)return; this.closeLate(); this.openBatch(); },
  openBatch() {
    if(!require('../../utils/feeding').allowFormula(this.data.feeding?.mode))return
    this.setData({ batch: { date: this.data.selectedDay || S.todayStr(), times: "", mls: "",
      applyMls: "", rows: [], error: "", msg: "" } });
  },
  closeBatch() { this.setData({ batch: null }); },
  batchInput(e) {
    const batch={...this.data.batch,[e.currentTarget.dataset.k]:e.detail.value,error:''}
    if(batch.rows.length&&e.currentTarget.dataset.k!=='applyMls')batch.changed=true
    const times=X.splitTokens(batch.times),amounts=X.splitTokens(batch.mls)
    batch.pairs=times.map((t,i)=>t+' → '+(amounts.length===1?amounts[0]:amounts[i]||'待填')+' ml').join('，')
    if(amounts.length>1&&times.length!==amounts.length)batch.error='奶量个数与时间个数不一致'
    this.setData({batch})
  },
  batchPreview(append) {
    const b = this.data.batch;
    const built = X.buildBatchRows(b.date, b.times, b.mls, (b.rows || []).length)
      .map(r => ({ ...r, key: S.uid() }));
    if(!built.length)return this.setData({batch:{...b,error:"请先填写时间"}})
    const rows = append===true ? (b.rows || []).concat(built) : built;
    const checked = X.validateBatchRows(rows, this.careData(true).records, Date.now());
    this.setData({ batch: { ...b, changed:false, rows: checked, error: "", msg: append===true ? "已追加，可继续换日期添加" : "" } });
  },
  batchAppend() { this.batchPreview(true); },
  batchToggle(e) { const key = e.currentTarget.dataset.key;
    const rows = this.data.batch.rows.map(r => r.key === key ? { ...r, checked: !r.checked } : r);
    this.setData({ batch: { ...this.data.batch, rows: X.validateBatchRows(rows, this.careData(true).records, Date.now()) } }); },
  batchRemove(e) { const key = e.currentTarget.dataset.key;
    this.setData({ batch: { ...this.data.batch, rows: this.data.batch.rows.filter(r => r.key !== key) } }); },
  batchApplyMilk() {
    const b = this.data.batch;
    const out = X.applyMilkToChecked(b.rows, b.applyMls);
    this.setData({ batch: { ...b, rows: X.validateBatchRows(out.rows, this.careData(true).records, Date.now()),
      error: out.ok ? "" : out.error } });
  },
  confirmBatch() {
    if(this.data.batch?.changed)return this.setData({batch:{...this.data.batch,error:'输入有变化，请先核对列表或跨日追加'}})
    if (this.batchSaving || !this.data.batch || !require('../../utils/feeding').allowFormula(this.data.feeding?.mode)) return;
    const b = this.data.batch;
    let rows = X.validateBatchRows(b.rows, this.careData(true).records, Date.now());
    const todo = rows.filter(r => r.status === "待导入");
    if (!todo.length) { this.setData({ batch: { ...b, rows, error: "没有可导入的行，先修正标红行" } }); return; }
    if(this.data.sharedMode)return shared.saveBatch(this,todo);
    this.batchSaving = true;
    let done = 0, failed = false;
    try {
      for (const row of todo) {
        const rec = { id: S.uid(), type: "feed", ts: row.ts, kind: "奶粉", ml: row.ml,
          minutes: 0, food: "", note: "手动批量补录", batchKey: X.batchKey(row) };
        let skipped = false;
        S.commitLatest(db => {
          if(!require('../../utils/feeding').allowFormula(require('../../utils/feeding').view(db,'local').mode))throw Error('喂养方式已变化')
          if (db.records.some(r => r.batchKey === rec.batchKey)) { skipped = true; return false; }
          const again = X.validateBatchRows([row], db.records, Date.now())[0];
          if (again.status !== "待导入") { skipped = true; return false; }
          db.records.push(rec); db.lastFeedMl = row.ml;
        });
        if (!skipped) done++;
        rows = rows.map(r => r.key === row.key ? { ...r, status: "已导入", error: "" } : r);
      }
    } catch (e) { failed = true; }
    finally { this.batchSaving = false; }
    rows = X.validateBatchRows(rows, this.careData(true).records, Date.now());
    this.setData({ batch: { ...b, rows, error: failed ? "中途保存失败，已导入的不会重复，修正后重试剩余行" : "",
      msg: failed ? "" : "已导入 " + done + " 条" } });
    wx.showToast({ title: failed ? "部分失败，可重试" : "已导入 " + done + " 条", icon: "none" });
    this.onShow();
    this.setData({ batch: { ...b, rows, error: failed ? "中途保存失败，已导入的不会重复，修正后重试剩余行" : "",
      msg: failed ? "" : "已导入 " + done + " 条" } });
  },
  goModule(e) { wx.navigateTo({ url: e.currentTarget.dataset.url }); },
  goSettings() { wx.navigateTo({ url: "/pages/settings/settings" }); },
  openFeedback() { this.setData({ feedback: true, feedbackText: "" }); },
  closeFeedback() { this.setData({ feedback: false }); },
  copyFeedback() {
    const text = (this.data.feedbackText || "").trim();
    if (!text) { wx.showToast({ title: "写一句话再复制", icon: "none" }); return; }
    wx.setClipboardData({ data: M.feedbackText("记录页", text),
      success: () => { this.setData({ feedback: false });
        wx.showToast({ title: "已复制，粘贴发微信就行", icon: "none" }); },
      fail: () => wx.showToast({ title: "复制失败，请重试", icon: "none" }) }); // 76 失败不误报，弹窗与文本保留可重试
  },
  add(e) {
    const k = e.currentTarget.dataset.k;
    if(this.data.sharedMode&&["feed","diaper","sleep"].includes(k))return this.openLate({currentTarget:{dataset:{tab:k}}});
    if (k === "vaccine") { getApp().activeDay = S.todayStr(); wx.navigateTo({ url: "/pages/vaccine/vaccine" }); return; }
    wx.navigateTo({ url: "/pages/record/record?type=" + k + "&day=" + (this.data.selectedDay || S.todayStr()) });
  },
  editFeed(e) {
    const id = e.currentTarget.dataset.id;
    if (id) wx.navigateTo({ url: '/pages/record/record?type=feed&id=' + encodeURIComponent(id) });
  },
  editSleep(e) {
    const id = e.currentTarget.dataset.id;
    if (id) wx.navigateTo({ url: '/pages/record/record?type=sleep&id=' + encodeURIComponent(id) });
  },
  editGeneric(e) { const { id, type } = e.currentTarget.dataset;
    if (id) wx.navigateTo({ url: '/pages/record/record?type=' + type + '&id=' + encodeURIComponent(id) }); },
  preview(e) {
    const path = e.currentTarget.dataset.path;
    if (path) wx.previewImage({ urls: [path] });
  },
  del(e) {
    if(this.data.sharedMode)return shared.changeDetail(this,e.currentTarget.dataset.id,"undo");
    const id = e.currentTarget.dataset.id;
    wx.showModal({
      title: "删除这条记录？", confirmText:"删除",cancelText:"取消",success: res => {
        if (!res.confirm) return;
        // 异常路径：先写库成功再清理文件；写库失败记录与文件都保留可重试；
        // 共用引用不删，删除失败入待清理队列。
        const db = S.load();
        const rec = db.records.find(r => r.id === id);
        db.records = db.records.filter(r => r.id !== id);
        try { S.save(db); } catch (e) {
          wx.showToast({ title: "删除失败，请重试", icon: "none" }); return;
        }
        if(rec&&!rec.photoPath)this.setData({undo:{kind:"deleted",id,record:rec,label:"已删除"}})
        if(this.data.detail)this.closeDetail()
        this.onShow();
        if (rec && rec.photoPath && !db.records.some(r => r.photoPath === rec.photoPath)) {
          S.deletePhotoFile(rec.photoPath).then(ok => { if (!ok) C.enqueue(rec.photoPath); });
        }
      }
    });
  }
}));
