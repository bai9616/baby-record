const S = require("../../utils/store.js");

const V=require('../../utils/vaccinePlan')
const R=require('../../utils/route')
Page({
  selectMode(e) {
    const mode=e.currentTarget.dataset.mode
    if(mode===this.data.mode||this.planSaving)return
    this.setData({mode})
    this.setOptions(this.data.options.map(o=>o.locked?o:{...o,
      checked:mode==='custom'?false:o.paid?(mode==='mixed'&&o.checked):true}))
  },
  regionChanged(e){this.setData({region:e.detail.value})},
  source(e){wx.setClipboardData({data:e.currentTarget.dataset.url})},
  setOptions(options){
    const byMonth={}
    options.forEach((o,i)=>{
      if(o.paid&&!o.locked&&this.data.mode==='free')return
      const month=o.date?o.date.slice(0,7):'待门诊确认'
      if(!byMonth[month])byMonth[month]=[]
      byMonth[month].push({...o,i})
    })
    const months=Object.keys(byMonth).sort((a,b)=>a===b?0:a==='待门诊确认'?-1:b==='待门诊确认'?1:a.localeCompare(b)).map(label=>({label,items:byMonth[label]}))
    this.setData({months})

    this.setData({options,overlap:require('../../utils/careReference').overlap(options)})
  },
  choose() {
    this.planSaving=false
    const db=S.load(), plan=db.vaccinePlan
    const ids=plan?.ids || Object.keys(plan||{})
    this.snapshot=JSON.stringify([db.baby.birth,plan,db.vaccines])
    this.setData({mode:plan?.mode || (plan?'custom':'free'),region:plan?.region || []})
    const options=V.catalog.map(([id,m,name])=>({
      id,name,paid:m==null,locked:!!db.vaccines[id],
      checked:!!db.vaccines[id] || (plan?ids.includes(id):m!=null),
      date:db.vaccines[id]?.date || plan?.dates?.[id] || (typeof plan?.[id]==='string'?plan[id]:'') || V.due(db.baby.birth,m)
    }))
    this.setOptions(options);this.setData({choosing:true,initial:!plan})
  },
  toggleOption(e) {
    const i=+e.currentTarget.dataset.i, o=this.data.options[i]
    if(o&&!o.locked&&o.paid&&this.data.mode==='free')this.setData({mode:'mixed'})
    if(o&&!o.locked)this.setOptions(this.data.options.map((v,n)=>n===i?{...v,checked:!o.checked}:v))
  },
  selectFree(e) {
    const all=e.currentTarget.dataset.mode==='all'
    this.setOptions(this.data.options.map(o=>o.paid||o.locked?o:{...o,checked:all}))
  },
  pickPlan(e) {
    const i=Number(e.currentTarget.dataset.i)
    this.setOptions(this.data.options.map((o,n)=>n===i&&!o.locked?{...o,date:e.detail.value}:o))
  },
  cancelPlan(){this.planSaving=false;this.setData({choosing:false})},
  savePlan() {
    if(this.planSaving)return // 第五轮：确认弹窗期间连点不重复弹/重复提交
    const db=S.load(), ids=[], dates={}
    for(const o of this.data.options){
      if(!o.checked)continue
      ids.push(o.id)
      if(o.locked) {
        if(db.vaccinePlan?.dates?.[o.id])dates[o.id]=db.vaccinePlan.dates[o.id]
        continue
      }
      if(o.date && o.date<db.baby.birth)return wx.showToast({title:'计划早于出生日期',icon:'none'})
      if(o.date && o.date!==V.due(db.baby.birth,V.catalog.find(v=>v[0]===o.id)[1]))dates[o.id]=o.date
    }
    this.planSaving=true
    const commit=()=>{
      try{
        // R-010-D 同类风险：确认弹窗期间可能有并发写入，提交时重读最新库只改计划字段
        const fresh=S.load()
        if(this.snapshot!==JSON.stringify([fresh.baby.birth,fresh.vaccinePlan,fresh.vaccines])){
          this.planSaving=false
          return wx.showToast({title:'资料已变化，请重新打开方案',icon:'none'})
        }
        const prev=fresh.vaccinePlan||{}
        const known=new Set(this.data.options.map(o=>o.id))
        for(const id of prev.ids||[])if(!known.has(id))ids.push(id)
        for(const id of Object.keys(prev.dates||{}))if(!known.has(id))dates[id]=prev.dates[id]
        fresh.vaccinePlan={...prev,ids,dates,mode:this.data.mode,region:this.data.region}
        S.save(fresh)
      }catch(e){this.planSaving=false;return wx.showToast({title:'保存失败，请重试',icon:'none'})}
      this.setData({choosing:false,ym:"",selected:""})
      this.refresh()
    }
    if(this.data.options.some(o=>!o.checked&&db.vaccinePlan?.ids?.includes(o.id)) || ids.some(id=>['opt_five','opt_four','opt_ipv','opt_hav','opt_men'].includes(id))){
      wx.showModal({title:'请核对接种证',content:'未勾选的计划将移出日历，已接种和手填预约保留。'+(this.data.overlap||'联合疫苗、自选单苗可能与免费剂次重叠。请按门诊方案取消重复项目，系统不会自动替换。'),confirmText:'已核对',cancelText:'返回调整',
        success:r=>{if(r.confirm)commit();else this.planSaving=false},fail:()=>{this.planSaving=false}})
    }else commit()
  },
  changeMonth(e){
    const [y,m]=this.data.ym.split('-').map(Number)
    const t=new Date(y,m-1+Number(e.currentTarget.dataset.step),1)
    this.calendar(t.getFullYear()+'-'+S.pad(t.getMonth()+1),'')
  },
  pickMonth(e){this.calendar(e.detail.value.slice(0,7),'')},
  pickDay(e){this.calendar(this.data.ym,e.currentTarget.dataset.day)},
  calendar(ym,selected){
    const marks={}
    for(const e of this.events){
      const mark=marks[e.date] || (marks[e.date]={plans:[],logs:[],pics:[]})
      mark[e.done?'logs':'plans'].push(e.name)
    }
    const month=this.events.filter(e=>e.date.startsWith(ym))
    this.setData({ym,selected,cells:R.calendar(ym,marks),entries:selected?month.filter(e=>e.date===selected):month})
  },
  openEntry(e){
    if(e.currentTarget.dataset.kind==='custom')this.tapCustom(e)
    else this.tapVaccine(e)
  },

  data:{watchHint:require('../../utils/watch').genericHint, born: false, groups: [], customs: [], checkups: [], editing: null },
  onLoad(query){if(require('../../utils/onboarding').secondary())return;
    if(/^\d{4}-\d{2}-\d{2}$/.test(query.day))this.setData({ym:query.day.slice(0,7),selected:query.day})
  },
  onShow() {if(require('../../utils/onboarding').secondary())return; if(!this.data.choosing && !this.data.editing)this.refresh(); },
  refresh() {
    const db = S.load();
    if(db.immunization){
      // This branch predates the V3 editor. Never initialize a second plan.
      const ledger=db.immunization
      const linked=new Set((ledger.links||[]).filter(link=>link.state==='active').map(link=>link.planId))
      const entries=(list,key)=>Array.isArray(list)?list.map(item=>({
        name:item?.displayName||'未命名记录',date:(key==='manualDate'&&item?.appointmentDate)||item?.[key]||'未填日期'
      })):[]
      this.setData({inherited:{...require('../../utils/stageTools').vaccine(db),
        plans:entries(ledger.plans?.filter?.(r=>r?.state!=='cancelled'&&!linked.has(r?.id)),'manualDate'),
        events:entries(ledger.events?.filter?.(r=>r?.status==='active'),'actualDate')},
        choosing:false,editing:null})
      return
    }
    this.setData({inherited:null})
    this.activeDay=getApp().activeDay||S.todayStr();getApp().activeDay=null;
    if (!db.baby.birth) { this.setData({ born: false }); return; }
    const birth = new Date(db.baby.birth + "T00:00:00");
    const now = new Date(); now.setHours(0, 0, 0, 0);
    const groups = [];
    const today=S.todayStr()
    this.events=V.events(db)
    const next=this.events.find(e=>!e.done && e.date>=today)
    const ym=this.data.ym || (next?.date || today).slice(0,7)
    this.calendar(ym,this.data.selected || '')
    const rows=V.rows(db).sort((a,b)=>(a.date||'9999').localeCompare(b.date||'9999'))
    for(const {id,name,date,done,paid,note} of rows){
      const rec=db.vaccines[id]
      const label=date || '待定日期'
      const item={id,name,done,status:done?'已打':!date?'待定':date<today?'未登记':'计划',
        color:done?'#14755e':'#A44230',sub:(paid?'自选':'免费')+' · '+(done?[rec.date,rec.place,rec.note].filter(Boolean).join(' · '):note||'参考日期')}
      const g=groups[groups.length-1]
      if(g && g.label===label)g.items.push(item)
      else groups.push({label,items:[item]})
    }
    this.setData({today,birth:db.baby.birth})
    if(!db.vaccinePlan)this.choose()
    const customs = db.customVaccines.map(c => ({
      id: c.id, name: c.name, done: !!c.date,
      sub: (c.date ? "已打 " + c.date : (c.plan ? "计划 " + c.plan : "")) + (c.note ? " · " + c.note : "")
    }));
    const checkups = S.CHECKUP_NODES.map(([id, months, name]) => {
      const rec = db.checkupsDone[id];
      const due = S.addMonths(birth, months);
      return {
        id, name, done: !!rec,
        sub: rec ? rec.date + (rec.note ? " · " + rec.note : "") : (isNaN(+due)?'请补充出生日期':S.fmtDate(due)),
        status: rec ? "已做" : (now >= due ? "待做" : "未到"),
        color: rec ? "#14755E" : (now >= due ? "#A44230" : "#795E56")
      };
    });
    this.setData({ born: true, groups, customs, checkups, editing: null });
  },
  tapVaccine(e) {
    this.editSaving=false
    const db = S.load(); const id = e.currentTarget.dataset.id;
    const v = V.catalog.find(x => x[0] === id);
    const rec = db.vaccines[id] || {};
    this.setData({ editing: {
      watch:require('../../utils/watch').confirmedCard({id,date:rec.date,done:!!rec.date,name:v[2]}),
      kind: "vaccine", id, title: "💉 " + v[2],
      plan:V.rows(db).find(o=>o.id===id).date || '', date: rec.date || '', place: rec.place || "", note: rec.note || "",
      marked: !!db.vaccines[id]
    }});
  },
  tapCustom(e) {
    this.editSaving=false
    const db = S.load(); const id = e.currentTarget.dataset.id || "";
    const c = db.customVaccines.find(x => x.id === id) || {};
    this.setData({ editing: {
      watch:require('../../utils/watch').confirmedCard({kind:'custom',id,date:c.date,done:!!c.date,name:c.name}),
      kind: "custom", id, title: "💉 " + (id ? "自定义疫苗" : "添加自定义疫苗"),
      name: c.name || "", plan: c.plan || "", date: c.date || "", note: c.note || "",
      marked: !!id
    }});
  },
  tapCheckup(e) {
    this.editSaving=false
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
    if(e.currentTarget.dataset.k==='date')ed.atSite=false;
    this.setData({ editing: ed });
  },
  cancelEdit() { this.editSaving=false; this.setData({ editing: null }); },
  toggleSite(){this.setData({editing:{...this.data.editing,atSite:!this.data.editing.atSite}})},
  dismissWatch(){this.setData({savedWatch:null})},
  onHide(){this.setData({savedWatch:null})},
  saveEdit() {
    if (this.editSaving || !this.data.editing) return; // 第五轮：连点只保存一次（自定义疫苗不重复新增）
    const db = S.load(); const ed = this.data.editing;
    if(db.immunization)return wx.showToast({title:'分省档案只读',icon:'none'})
    if([ed.date,ed.plan].some(d=>d&&!require('../../utils/photoTimeline').isDate(d)))return wx.showToast({title:'请核对日期',icon:'none'})
    if(ed.date && (ed.date> S.todayStr() || ed.date<db.baby.birth))return wx.showToast({title:'实际日期超出范围',icon:'none'})
    if(ed.plan && ed.plan<db.baby.birth)return wx.showToast({title:'计划早于出生日期',icon:'none'})
    if(ed.kind==='vaccine' && !ed.date){
      if(!ed.plan)return wx.showToast({title:'请选择计划日期',icon:'none'})
      if(!db.vaccinePlan||typeof db.vaccinePlan!=='object'||Array.isArray(db.vaccinePlan)||db.immunization)return wx.showToast({title:'请先核对接种计划',icon:'none'})
      const dates=db.vaccinePlan.dates
      if(dates!==undefined&&(!dates||typeof dates!=='object'||Array.isArray(dates)))return wx.showToast({title:'计划格式异常，未保存',icon:'none'})
      if(dates)dates[ed.id]=ed.plan
      else if(Array.isArray(db.vaccinePlan.ids))db.vaccinePlan.dates={[ed.id]:ed.plan}
      else db.vaccinePlan[ed.id]=ed.plan
    } else if (ed.kind === "vaccine") {
      db.vaccines[ed.id] = { ...db.vaccines[ed.id], date: ed.date || S.todayStr(), place: ed.place, note: ed.note };
    } else if (ed.kind === "checkup") {
      db.checkupsDone[ed.id] = { date: ed.date || S.todayStr(), note: ed.note };
    } else {
      if (!ed.name.trim()) { wx.showToast({ title: "填一下疫苗名称", icon: "none" }); return; }
      const data = { name: ed.name.trim(), plan: ed.plan, date: ed.date, note: ed.note };
      if (ed.id) Object.assign(db.customVaccines.find(x => x.id === ed.id), data);
      else db.customVaccines.push(Object.assign({ id: S.uid() }, data));
    }
    this.editSaving = true;
    try { S.save(db); } catch (e) {
      this.editSaving = false;
      return wx.showToast({title:'保存失败，请重试',icon:'none'});
    }
    this.setData({ym:(ed.date||ed.plan||S.todayStr()).slice(0,7),selected:""}); this.refresh();
    if(ed.kind==='vaccine'&&!ed.marked&&ed.atSite&&ed.date===S.todayStr()){
      const watch=require('../../utils/watch')
      this.setData({savedWatch:V.events(db).filter(x=>x.done&&x.date===ed.date).map(watch.confirmedCard).filter(Boolean)})
      wx.pageScrollTo?.({scrollTop:0,duration:0})
    }
  },
  unmark() {
    if (this.editSaving || !this.data.editing) return;
    const db = S.load(); const ed = this.data.editing;
    if (ed.kind === "vaccine") delete db.vaccines[ed.id];
    else if (ed.kind === "checkup") delete db.checkupsDone[ed.id];
    else db.customVaccines = db.customVaccines.filter(x => x.id !== ed.id);
    this.editSaving = true;
    try { S.save(db); } catch (e) {
      this.editSaving = false;
      return wx.showToast({title:'保存失败，请重试',icon:'none'});
    } this.setData({ym:(ed.date||ed.plan||S.todayStr()).slice(0,7),selected:""}); this.refresh();
  }
});
