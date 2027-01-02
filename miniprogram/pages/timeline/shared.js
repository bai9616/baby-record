const display=require('../../utils/recordDisplay')
const auth=require('../../utils/session')
const mode=require('../../utils/accountMode')
const L=require('../../utils/sharedLedger')
const quickBlank={pendingFeed:0,pendingDiaper:'',pendingFeedDay:'',pendingDiaperDay:'',customFeed:'',showCustom:false,
  editingPresets:false,milkReview:null,undo:null,summary:null,selectedDay:'',lastFeedMl:0,repeatFeed:null,lastFeedShort:'',lastDiaperShort:'',lastSleepShort:'',lastDiaperText:'',lastSleepText:'',feedGap:'',sleepStartTime:'',sleeping:false,sleepingDur:'',lastWake:'',daySleep:'',sleepToday:'',lastFeed:'',isToday:true,feedPresets:[],quickStyle:{},sharedForm:false}
const blank={stageTools:null,feedingEdit:null,feeding:null,feedingSaved:"",feedingError:"",familyLoading:false,pendingCount:0,canStartSharing:false,sharedBabyName:'',sharedMode:false,house:null,sharedError:'',sharedFrom:'',sharedView:null,sharedDraft:'',sharedEdit:null,
  lastDiaper:'',sharedType:'milk',sharedPresets:[],sharedLast:0,sharedOrder:[],sharedDiaper:'',sharedFold:false,
  sharedQueue:[],sharedBusy:false,sharedDay:'',sharedTime:'',sharedPaused:0}
const valid=(p,s)=>s&&p.ledger===s&&s.token===auth.token()
function clock(p){
  const s=p.ledger
  return s?.serverTime?s.serverTime+Math.max(0,Date.now()-s.verified):Date.now()
}
function hide(p){
  if(p.suppCtx||p.data.sup)require('./supp').clear(p)
  p.careRows=[]
  p.careById=null
  p.setup=null
  p.personalPresets=null
  p.customPresets=null
  if(!p.ledger&&!p.data.sharedMode)return
  clearInterval(p.poll)
  p.ledger=null
  p.setData({...blank,...(p.localQuick||{}),panel:"",extras:false,groups:[],todos:[],week:null,sleepTrend:[],sleepDN:null,late:null,batch:null,detail:null,milkReview:null,presetText:""})
  p.localQuick=null
}
function personal(p,remote,excluded){
  if(mode.gate)return []
  try{
    const db=require('../../utils/store').load()
    p.customPresets=Array.isArray(db.feedPresets)&&db.feedPresets.length?require("../../utils/insights").feedPresets(db):null
    p.personalPresets=require('../../utils/insights').feedPresets(db)
    p.setData({historyError:''})
    return require('./history')(db,remote,excluded)
  }catch(e){
    p.setData({historyError:'原记录读取失败，请保留数据，暂勿恢复备份'})
    return []
  }
}
function offline(p,date){
  const rows=personal(p,[])
  if(!rows.length)return
  const today=L.day(Date.now())
  p.setData({feeding:null})
  p.careRows=rows
  p.careById=new Map(rows.map(r=>[r.id,r]))
  const house={write:false,offline:true}
  const sharedView=L.view(rows,date||today,house)
  const groups=groupRows(sharedView.details,house)
  const d=sharedView.today
  const last=rows.filter(x=>(!date||date===today||L.day(x.ts)===date)&&['milk','breast','feeding','expressed','readyMilk'].includes(x.type)&&x.ts<=Date.now()).sort((a,b)=>b.ts-a.ts)[0]
  p.setData({house,groups,sharedDay:date||today,sharedToday:today,selectedDay:date||today,isToday:!date||date===today,
    sharedView,lastFeed:last?L.dateTime(last.ts)+' · '+L.describe(last):'暂无',summary:{recordCount:sharedView.details.length,feedMl:d.milk,feedCount:d.feeds,diaperTotal:d.diapers,missingMl:d.unknown},
    sleepToday:display.fmt(d.sleep),daySleep:display.fmt(d.sleep)})
}
function lock(p,message){
  const date=p.data.sharedDay
  hide(p)
  p.setData({sharedMode:true,sharedError:message})
  offline(p,date)
}
function render(p){
  const s=p.ledger
  if(!valid(p,s)||!s.me)return
  const ledger=L.open(s.scope)
  const q=ledger.read()
  if(require('../../utils/accountMode').familyOnly&&s.me.write&&!q.feedingV1){
    const local=require('../../utils/store').load()
    const F=require('../../utils/feeding')
    const preferred=local.feedingV1?.[JSON.stringify(['local','born'])]?.mode
    if(preferred){
      F.configure(q,s.scope,'born',preferred)
      ledger.updateFeeding(box=>{box.feedingV1=q.feedingV1})
    }
  }
  const today=L.day(clock(p))
  if(today!==p.data.sharedToday){
    const follow=p.data.sharedDay===p.data.sharedToday&&!p.data.sharedEdit&&!p.data.sharedTime&&!p.data.sharedDraft&&!p.data.sharedDiaper
    p.setData({sharedToday:today,...(follow?{sharedDay:today}:{})})
  }
  const sharedQueue=q.items.map(x=>{
    const latest=s.rows.get(x.target)
    const conflict=x.target&&x.version!==latest?.version
    const text=x.row?L.dateTime(x.row.ts)+' '+L.describe(x.row):
      ({finish:'结束睡眠',undo:'撤销',same:'合并重复',distinct:'保留两笔'})[x.kind]
    return {id:x.opId,text,previous:x.previous||'',conflict:!!conflict,
      latest:latest?L.describe(latest):'已撤销或不可见',canRetry:!!(conflict&&latest&&x.kind==='edit')}
  })
  const remote=[...s.rows.values()]
  const past=s.history?.records||[]
  const archived=require('./history')({records:past},[]).map(r=>({...r,local:false,archived:true,name:'家庭历史'}))
  const rows=remote.concat(archived,personal(p,remote,new Set(past.map(r=>r.source))))
  require("../../utils/feeding").validate({feedingV1:q.feedingV1})
  const feeding=require('../../utils/feeding').view({...q,records:rows.filter(r=>!r.deleted&&!r.review).map(asRecord).map(r=>({...r,babyId:s.scope}))},s.scope)
  p.careRows=rows
  p.careById=new Map(rows.map(r=>[r.id,r]))
  const currentDay=p.data.sharedDay===today
  const recap=display.recent(currentDay?rows:rows.filter(r=>L.day(r.ts)===p.data.sharedDay&&(!r.end||L.day(r.end)===p.data.sharedDay)),clock(p),t=>L.dateTime(t).slice(-5),L.describe)
  const recent=recap.lastFeedMl
  if(recent)feeding.amounts.formula=recent
  const lastDiaper=rows.filter(x=>x.type==='diaper'&&(currentDay||L.day(x.ts)===p.data.sharedDay)&&!x.deleted&&!x.review).sort((a,b)=>b.ts-a.ts)[0]
  p.setData({feeding,lastDiaper:lastDiaper?diaper(lastDiaper.value):''})
  const presets=p.customPresets||require("../../utils/insights").commonAmounts(rows,[recent,...(p.personalPresets||[]),60,90,120,150,180].filter(Boolean)).slice(0,5)
  const sharedView=L.view(rows,p.data.sharedDay,s.me)
  for(const x of [sharedView.week,sharedView.month])if(x){
    x.sleepText=display.fmt(x.sleep)
    x.breastText=display.fmt(x.breast)
  }
  const groups=groupRows(sharedView.details,s.me)
  const minutes=display.fmt
  const timer=sharedView.timer
  const dur=minutes(require('../../utils/liveSleep')(sharedView.today.sleep,timer&&!timer.review?timer.ts:null,p.data.sharedDay,clock(p),Date.parse(p.data.sharedDay+'T00:00:00+08:00')))
  p.setData({familyHeadline:require('../../utils/familyHeadline')(s.me.baby),familyLoading:false,selectedDay:p.data.sharedDay,isToday:p.data.sharedDay===today,
    feedPresets:presets,lastFeedMl:recent,daySleep:dur,sleepToday:dur,sleeping:currentDay&&!!timer,
    sleepStartTime:timer?L.dateTime(timer.ts).slice(-5):'',sleepingDur:timer?minutes(Math.max(0,Math.floor((clock(p)-timer.ts)/60000))):'',
    ...recap,
    groups,summary:{recordCount:sharedView.details.filter(r=>!r.review).length,knownMl:sharedView.today.milk||null,breastMin:sharedView.today.breast,feedMl:sharedView.today.milk,feedCount:sharedView.today.feeds,diaperTotal:sharedView.today.diapers,missingMl:sharedView.today.unknown},
    pendingCount:(s.me.members||[]).filter(x=>x.role==='pending').length,house:s.me,sharedFrom:L.dateTime(s.me.from),sharedPaused:q.paused?L.dateTime(q.paused):'',
    sharedPresets:presets,sharedLast:recent,
    sharedQueue,sharedView},()=>{
    if(!valid(p,s)||typeof getApp!=='function'||!getApp()?.openFamilyFeeding)return
    const component=p.selectComponent?.('#familyFeed')
    if(!component)return
    getApp().openFamilyFeeding=false
    if(s.me.write)component.reopenGuide()
    wx.pageScrollTo?.({selector:'#familyFeed',duration:0})
  })
  if(s.restore){
    p.setData({undo:{kind:'restore',label:'已删除',id:s.restore.id,version:s.restore.version,scope:s.scope}})
    s.restore=null
  }
  if(s.saved){
    const r=s.rows.get(s.saved.id)
    if(r&&r.version===s.saved.version)p.setData({undo:{kind:'family',id:r.id,version:r.version,label:L.describe(r)}})
    s.saved=null
  }
  if(p.data.undo?.kind==='family'&&p.data.undo.version!==s.rows.get(p.data.undo.id)?.version)p.setData({undo:null})
  if(p.stageDay!==p.data.sharedDay||!p.data.stageTools){
    p.stageDay=p.data.sharedDay
    p.loadStageTools?.(p.stageDay)
  }
  p.refreshCareSummary?.()
  require('./supp').paint(p,s.me)
  if(p.data.detail)p.refreshDetail()
}
async function refresh(p,status){
  const s=p.ledger
  if(!valid(p,s))return
  if(s.busy){s.again=true;return}
  s.busy=true
  p.setData({sharedBusy:true})
  try{
    if(s.warm){
      const w=s.warm
      s.warm=null
      if(!status?.scope)status=await auth.request('status',{startup:'timeline'})
      if(!valid(p,s))return
      if(status.scope===w.scope&&status.member===w.member&&!status.stopped&&status.baby&&status.seq===w.cursor&&status.role===w.role){
        s.rows=w.rows
        s.cursor=w.cursor
      }
    }
    await L.sync(s,()=>valid(p,s),status)
    if(!valid(p,s))return
    const back=p.returnState
    p.returnState=null
    const same=back&&s.me&&back.token===s.token&&back.scope===s.scope&&back.member===s.me?.member&&!s.editTicket&&!s.problem
    if(same&&back.sharedDay&&(!s.me.startDay||back.sharedDay>=s.me.startDay)&&(!s.me.endDay||back.sharedDay<=s.me.endDay)&&back.sharedDay<=L.day(clock(p))){
      p.setData({sharedDay:back.sharedDay})
    }
    render(p)
    if(same&&back.scrollTop>0&&p.data.sharedDay===back.sharedDay){
      const restore=()=>{if(valid(p,s))wx.pageScrollTo?.({scrollTop:back.scrollTop,duration:0})}
      if(wx.nextTick)wx.nextTick(restore);else restore()
    }
    if(same&&s.me.write&&!p.data.late&&!p.data.batch&&p.data.sharedDay===back.sharedDay){
      const blocked=(!back.late?.editId&&!require('../../utils/feeding').allowFormula(p.data.feeding?.mode,null,back.late?.feedKind))||p.data.feeding?.mode==='formula'&&['母乳','母乳瓶喂'].includes(back.late?.feedKind)
      const id=back.late?.editId
      const row=id&&s.rows.get(id)
      const safe=!id||!!(row&&row.version!=null&&row.version===back.late.version&&detailInfo(p,id).canChange)
      if(!safe)wx.showToast({title:'记录或权限已变化，请重新打开',icon:'none'})
      if(!blocked&&safe)p.setData({late:back.late,batch:require('../../utils/feeding').allowFormula(p.data.feeding?.mode)?back.batch:null})
    }
    p.setData({sharedError:s.problem||''})
    const ticket=s.editTicket
    s.editTicket=null
    if(ticket){
      if(require('../../utils/journeyEdit').allowed(ticket,s)&&detailInfo(p,ticket.id).canChange){
        changeDetail(p,ticket.id,'edit')
      }else wx.showToast({title:'记录已变化或无编辑权限',icon:'none'})
    }
  }catch(err){
    if(!valid(p,s))return
    if(err.removed){
      auth.select(false)
      p.returnState=null
      p.lateDraft=null
      hide(p)
      p.setData({...quickBlank,needsFamily:true,historyError:'',todoCount:0})
      return
    }
    if(err.renewed)return show(p)
    if(err.setup){
      lock(p,'')
      p.setup={scope:err.setup,token:s.token}
      p.setData({canStartSharing:true,sharedBabyName:err.suggestion||''})
      return
    }
    if(p.data.familyLoading||err.locked||!s.verified||Date.now()-s.verified>60000||/授权|登录|切换|暂停/.test(err.message)){
      lock(p,err.message)
      return
    }
    p.setData({sharedError:err.message})
  }finally{
    s.busy=false
    if(valid(p,s)){
      p.setData({sharedBusy:false})
      if(s.again){s.again=false;refresh(p)}
    }
  }
}
function show(p,status){
  if(!mode.enabled)return false
  p.setData({accountFeature:true})
  if(!auth.selected()||!auth.token()){p.returnState=null;hide(p);return false}
  p.clearSleepTimer?.()
  hide(p)
  p.setData({late:null,detail:null,batch:null,panel:"",extras:false})
  p.loadQuickOrder?.()
  p.localQuick={}
  for(const k of Object.keys(quickBlank))p.localQuick[k]=p.data[k]??quickBlank[k]
  const s=p.ledger={editTicket:require('../../utils/journeyEdit').take(auth.token()),started:Date.now(),rows:new Map(),cursor:0,token:auth.token()}
  if(p.warm?.token===s.token&&Date.now()-p.warm.at<60000)s.warm=p.warm
  p.warm=null
  const sharedOrder=require('../../utils/quickOrder').read().map(k=>({key:k==='feed'?'milk':k,title:({feed:'喂奶',sleep:'睡眠',diaper:'尿布'})[k]}))
  const order=require('../../utils/quickOrder')
  p.setData({...blank,...quickBlank,quickStyle:order.layout(order.read()),sharedOrder,familyLoading:true,sharedMode:true,selectedDay:L.day(Date.now()),sharedDay:L.day(Date.now()),sharedToday:L.day(Date.now())})
  refresh(p,status)
  p.poll=setInterval(()=>{
    if(!valid(p,s))return
    if(Date.now()-(s.verified||s.started)>60000)return lock(p,'请重新核对家庭授权')
    refresh(p)
  },8000)
  return true
}
function enqueue(p,items){
  const s=p.ledger
  if(!valid(p,s)||!s.me?.write||Date.now()-s.verified>60000){
    p.setData({sharedError:'请重新核对家庭授权'})
    return false
  }
  try{
    L.open(s.scope).add(items)
    p.setData({sharedForm:false,pendingFeed:0,pendingDiaper:'',customFeed:'',showCustom:false,sharedDraft:'',sharedEdit:null,sharedTime:'',sharedError:'',sharedDiaper:''})
  }catch(_){p.setData({sharedError:'待传保存未确认，请检查空间并核对后重试'});return false}
  render(p)
  refresh(p)
  return true
}
function submit(p,kind,value){
  const {sharedDay,sharedTime,sharedEdit,house}=p.data
  const ts=sharedTime?L.start(sharedDay)+Number(sharedTime.slice(0,2))*3600000+Number(sharedTime.slice(3))*60000:
    sharedEdit?sharedEdit.ts:clock(p)
  if(!sharedTime&&!sharedEdit&&sharedDay!==L.day(ts))throw Error('补录请先选择时间')
  if(ts<house.from||ts>clock(p))throw Error('时间超出可记录范围')
  const row={type:kind,ts,value}
  if(kind==='sleep'){
    row.end=value===null?null:ts+value*60000
    delete row.value
    if(row.end>clock(p))throw Error('睡眠结束时间不能在未来')
  }
  if(sharedEdit&&sharedEdit.type!==kind)throw Error('请保持原记录类型')
  const item=sharedEdit?{kind:'edit',row,target:sharedEdit.id,version:sharedEdit.version,previous:L.describe(sharedEdit),confirmOther:!sharedEdit.mine}:{kind:'add',row}
  if(sharedEdit&&!sharedEdit.mine)return confirm(p,'确认更正其他成员的记录？',()=>enqueue(p,[item]))
  enqueue(p,[item])
}
function confirm(p,content,fn,del=false){
  const s=p.ledger
  wx.showModal({title:del?'删除这条记录？':'核对家庭记录',confirmText:del?'删除':'确定',cancelText:'取消',content,success:r=>{if(r.confirm&&valid(p,s))fn()}})
}
const methods={
  sharedBabyInput(e){this.setData({sharedBabyName:e.detail.value})},
  startSharing(){
    const setup=this.setup,baby=this.data.sharedBabyName.trim()
    const current=()=>setup&&this.setup===setup&&setup.token===auth.token()
    if(!current()||!baby||this.data.sharedBusy)return
    wx.showModal({title:'开启共享 · '+baby,content:'确认你有监护授权。家人将按权限查看或填写此后的喂奶、尿布和睡眠记录，不会上传本机历史和照片。',success:async r=>{
      if(!r.confirm||!current()||this.data.sharedBusy)return
      this.setData({sharedBusy:true})
      try{
        await auth.request('share',{scope:setup.scope,baby,guardian:true,confirm:true})
        if(current())show(this)
      }catch(err){
        if(current())this.setData({sharedBusy:false,sharedError:err.message})
      }
    }})
  },
  sharedTab(e){
    const type=e.currentTarget.dataset.type
    if(this.data.sharedEdit||this.data.sharedType===type)return
    const change=()=>this.setData({sharedType:type,sharedDraft:'',sharedDiaper:'',sharedError:''})
    if(this.data.sharedDraft||this.data.sharedDiaper)return confirm(this,'放弃当前未保存的填写内容？',change)
    change()
  },
  sharedPick(e){
    const v=e.currentTarget.dataset.value
    this.setData(this.data.sharedType==='diaper'?{sharedDiaper:v}:{sharedDraft:String(v)})
  },
  sharedExpand(){this.setData({sharedFold:!this.data.sharedFold})},
  sharedRefresh(){return this.ledger?refresh(this):show(this)},
  sharedDate(e){
    if(this.data.house?.offline)return offline(this,e.detail.value)
    if(this.data.sharedEdit)return this.setData({sharedError:'请先完成更正或取消'})
    this.setData({sharedDay:e.detail.value,sharedTime:''});render(this)
  },
  sharedClock(e){this.setData({sharedTime:e.detail.value})},
  sharedInput(e){this.setData({sharedDraft:e.detail.value})},
  sharedCancel(){this.setData({sharedForm:false,sharedDraft:'',sharedEdit:null,sharedTime:'',sharedDiaper:'',sharedError:''})},
  sharedAdd(e){
    const {type,value}=e.currentTarget.dataset
    const text=this.data.sharedDraft.trim()
    try{
      if(type==='batch'){
        const items=text.split('\n').map((line,i)=>{
          const parts=line.trim().split(/\s+/)
          const [d,t,v]=parts.length===2?[this.data.sharedDay,...parts]:parts
          const ts=Date.parse(d+'T'+t+':00+08:00')
          if(parts.length>3||!Number.isFinite(ts)||L.day(ts)!==d||L.time(ts)!==t||
             ts<this.data.house.from||ts>clock(this)||!/^\d+$/.test(v)||+v<1||+v>2000)throw Error('请核对第 '+(i+1)+' 行日期、时间和奶量')
          return {kind:'add',row:{type:'milk',ts,value:+v}}
        })
        return confirm(this,items.map(x=>L.dateTime(x.row.ts)+' · '+x.row.value+' mL').join('\n'),()=>enqueue(this,items))
      }
      if(type==='diaper'){
        if(!value)throw Error('请先选择尿布情况')
        return submit(this,type,value)
      }
      if(value==='empty')return submit(this,type,null)
      if(!/^\d+$/.test(text)||+text<1||+text>(type==='breast'?720:2000))throw Error('请填写有效的正整数')
      submit(this,type,+text)
    }catch(err){this.setData({sharedError:err.message})}
  },
  sharedAction(e){
    const {kind,id}=e.currentTarget.dataset
    const s=this.ledger
    if(!valid(this,s))return
    const row=s.rows.get(id)
    if(!row)return
    const mine=row.author===s.me.member
    if(kind==='edit')return beginEdit(this,row)
    const item={kind,target:id,version:row.version,confirmOther:!mine}
    if(kind==='finish')item.end=clock(this)
    confirm(this,({finish:'确认结束这次睡眠？',undo:'删除 '+row.name+' 的这笔记录？',
      same:'删掉这笔重复记录？',distinct:'保留这笔，算进总数？'})[kind],()=>enqueue(this,[item]),kind==='undo'||kind==='same')
  },
  sharedPause(){
    const q=L.open(this.ledger.scope)
    confirm(this,this.data.sharedPaused?'已核对下方待传内容，恢复并逐笔提交？':'暂停上传，家人仍可查看已同步数据。',()=>{
      q.pause(this.data.sharedPaused?0:Date.now());render(this);refresh(this)
    })
  },
  sharedDrop(e){
    const id=e.currentTarget.dataset.id
    confirm(this,'仅放弃本机待传项，不撤销云端已确认记录。',()=>{L.open(this.ledger.scope).drop(id);render(this);refresh(this)})
  },
  sharedRecheck(e){
    const s=this.ledger
    if(!valid(this,s)||s.busy)return
    const q=L.open(s.scope)
    const item=q.read().items.find(x=>x.opId===e.currentTarget.dataset.id)
    const latest=item&&s.rows.get(item.target)
    if(!latest||item.kind!=='edit')return
    confirm(this,'最新记录：'+L.describe(latest)+'。确认改为 '+L.describe(item.row)+'？',()=>{
      const {opId,...body}=item
      q.add([{...body,version:latest.version,previous:L.describe(latest)}])
      q.drop(opId)
      render(this);refresh(this)
    })
  }
}
// Route the original page controls to the scoped ledger without touching local records.
function quickSave(p,type,value){
  if(!p.data.house?.write||p.data.sharedEdit)return
  if(!p.data.isToday){
    p.openLate({currentTarget:{dataset:{tab:type==='milk'?'feed':type}}})
    p.setData({late:{...p.data.late,...(type==='diaper'?{diaperKind:diaper(value)}:{ml:value,customMl:String(value)})}})
    return
  }
  p.setData({sharedTime:''})
  try{submit(p,type,value)}catch(err){p.setData({sharedError:err.message})}
}
const scoped={
  pickDay(e){this.setData({pendingFeed:0,pendingDiaper:''});this.sharedDate(e)},
  backToday(){this.pickDay({detail:{value:this.data.sharedToday}})},
  chooseFeed(e){this.setData({pendingFeed:+e.currentTarget.dataset.ml,pendingFeedDay:this.data.selectedDay})},
  cancelFeed(){this.setData({pendingFeed:0})},
  confirmFeed(){if(this.data.feeding?.mode!=='breast'&&this.data.pendingFeed&&this.data.pendingFeedDay===this.data.selectedDay)quickSave(this,'milk',this.data.pendingFeed)},
  toggleCustom(){this.setData({showCustom:!this.data.showCustom})},
  chooseCustomFeed(){
    const v=this.data.customFeed.trim()
    if(!/^\d+$/.test(v)||+v<1||+v>2000)return this.setData({sharedError:'请填写 1 至 2000 ml'})
    this.setData({pendingFeed:+v,pendingFeedDay:this.data.selectedDay,sharedError:''})
  },
  chooseDiaper(e){this.setData({pendingDiaper:e.currentTarget.dataset.kind,pendingDiaperDay:this.data.selectedDay})},
  cancelDiaper(){this.setData({pendingDiaper:''})},
  confirmDiaper(){
    const v=this.data.pendingDiaper
    if(v&&this.data.pendingDiaperDay===this.data.selectedDay)quickSave(this,'diaper',v==='尿'?'尿湿':v==='便'?'便便':v)
  },
  toggleSleep(e){
    const timer=this.data.sharedView?.timer
    if(e.currentTarget.dataset.action==='end'){
      if(timer)this.sharedAction({currentTarget:{dataset:{kind:'finish',id:timer.id}}})
    }else if(!timer)quickSave(this,'sleep',null)
  }
}
function bind(page){
  for(const [key,fn] of Object.entries(scoped)){
    const local=page[key]
    page[key]=function(e){
      if(this.data.sharedMode){
        if(key==='toggleSleep'&&this.data.sharedView?.timer?.local){
          if(e.currentTarget.dataset.action==='end')return local.call(this,e)
          return
        }
        return fn.call(this,e)
      }
      if(local)return local.call(this,e)
    }
  }
  return page
}

const diaper=v=>({'尿湿':'尿','便便':'便'})[v]||v
// Project authorized rows into the original form model. Never persist this view in the personal database.
function asRecord(r){
  if(r.type==='feeding')return require('../../utils/feeding').record(r.id,r.ts,r.items)
  const base={id:r.id,ts:r.ts,note:r.familyNote||''}
  if(r.type==='sleep'&&r.legacyMinutes!==undefined)return {...base,type:'sleep',minutes:r.legacyMinutes}
  if(r.type==='sleep')return {...base,type:'sleep',startTs:r.ts,endTs:r.end,minutes:Math.round((r.end-r.ts)/60000)}
  if(r.type==='diaper')return {...base,type:'diaper',kind:diaper(r.value)}
  const drink=require('../../utils/drinks').labels[r.type]
  if(drink)return {...base,type:'feed',kind:drink,ml:r.value,minutes:0}
  const kind={milk:'奶粉',food:'辅食',breast:'母乳'}[r.type]
  return {...base,type:'feed',kind,ml:r.type==='milk'?r.value||0:0,mlMissing:r.type==='milk'&&r.value===null,
    minutes:r.type==='breast'?r.value:0,food:r.type==='food'?r.value:''}
}
function groupRows(rows,house){
  const S=require('../../utils/store')
  const groups=[]
  for(const r of rows.filter(r=>!r.review&&!r.deleted).sort((a,b)=>b.ts-a.ts)){
    const day=S.fmtDay(r.ts)
    if(groups[groups.length-1]?.day!==day)groups.push({day,items:[]})
    const timer=r.type==='sleep'&&!r.end
    const item=S.decorate(asRecord(r))
    const source=r.local?'仅自己可见':r.archived?'家庭历史':r.name+(r.endedBy?' · '+r.endedBy+' 结束':'')
    groups[groups.length-1].items.push({id:r.id,ico:item.ico,color:item.color,time:item.time,
      title:timer?'睡眠计时中':item.title,note:[source,r.familyNote].filter(Boolean).join(' · '),
      canChange:!!(!timer&&!r.local&&!r.archived&&house.write&&(house.manager||r.author===house.member))})
  }
  return groups
}
function careData(p,pending){
  const rows=(p.careRows||[]).filter(r=>!r.deleted&&!r.review)
  if(pending&&p.ledger?.scope){
    for(const item of L.open(p.ledger.scope).read().items){
      if(item.kind==='add')rows.push({...item.row,id:item.opId})
    }
  }
  return {records:rows.filter(r=>r.type!=='sleep'||r.end).map(asRecord),
    sleepingStart:rows.find(r=>r.type==='sleep'&&!r.end)?.ts,
    lastFeedMl:p.data.lastFeedMl,feedPresets:p.data.feedPresets}
}
function asRow(rec){
  const base={ts:rec.ts,familyNote:rec.note||''}
  if(rec.type==='sleep')return {...base,type:'sleep',end:rec.endTs}
  if(rec.type==='diaper')return {...base,type:'diaper',value:({'尿':'尿湿','便':'便便'})[rec.kind]||rec.kind}
  const drink=require('../../utils/drinks').typeOf(rec.kind)
  if(drink)return {...base,type:drink,value:rec.ml}
  if(rec.kind==='辅食')return {...base,type:'food',value:rec.food}
  if(rec.kind==='母乳')return {...base,type:'breast',value:rec.minutes}
  return {...base,type:'milk',value:rec.mlMissing?null:rec.ml}
}
function detailInfo(p,id){
  const r=p.careById?.get(id)
  return {sourceName:r?.name||'',canChange:!!(r&&!r.local&&!r.archived&&!r.deleted&&!r.review&&p.data.house?.write&&
    (r.author===p.data.house.member||p.data.house.manager))}
}
function changeDetail(p,id,kind){
  if(!detailInfo(p,id).canChange)return
  p.sharedAction({currentTarget:{dataset:{id,kind}}})
}
function beginEdit(p,r){
  if(!detailInfo(p,r.id).canChange||r.type==='sleep'&&!r.end)return
  const rec=asRecord(r), S=require('../../utils/store')
  p.closeDetail()
  if(r.type==='feeding')return p.setData({feedingEdit:{id:r.id,ts:r.ts,items:r.items,version:r.version}})
  p.openLate({currentTarget:{dataset:{tab:rec.type}}})
  const late={...p.data.late,originalKind:rec.kind||'',editId:r.id,version:r.version,date:L.day(r.ts),time:S.fmtTime(r.ts),note:rec.note}
  if(rec.type==='feed')Object.assign(late,{feedKind:rec.kind,food:rec.food,minutes:rec.minutes||'',mlMissing:rec.mlMissing,customMl:rec.ml?String(rec.ml):''})
  if(rec.type==='diaper')late.diaperKind=rec.kind
  if(rec.type==='sleep')Object.assign(late,{startDate:L.day(r.ts),startTime:S.fmtTime(r.ts),endDate:L.day(r.end),endTime:S.fmtTime(r.end)})
  p.setData({late})
}
function breastOnly(p){
  const scope=p.ledger?.scope
  return p.data.feeding?.mode==='breast'||!!(scope&&require('../../utils/feeding').view(L.open(scope).read(),scope).mode==='breast')
}
function saveCare(p,record,keep){
  const {late,house}=p.data
  const fail=error=>p.setData({late:{...late,error,savedMsg:''}})
  if(record.type==='feed'&&!late.editId&&['奶粉','水奶'].includes(record.kind)&&
    (breastOnly(p)||!require('../../utils/feeding').allowFormula(p.data.feeding?.mode,null,record.kind)))return fail('请先核对喂养方式')
  const row=asRow(record)
  if(!valid(p,p.ledger))return fail('请重新核对账号和家庭权限')
  if(!house?.write||row.ts<house.from||row.ts>clock(p)||row.end>clock(p))return fail('时间超出家庭可记录范围')
  if((row.type==='food'||row.familyNote)&&!house.careForm)return fail('家庭服务尚未更新，辅食和备注未保存')
  if(row.familyNote.length>500||row.type==='food'&&row.value.length>500)return fail('备注或辅食请控制在500字以内')
  let item={kind:'add',row}
  if(late.editId){
    const old=p.ledger?.rows.get(late.editId)
    if(!old||old.version!==late.version||!detailInfo(p,old.id).canChange)return fail('记录已变化，请重新打开核对')
    if(old.type!==row.type)return fail('更正时请保持原来的记录类型')
    if(Math.floor(row.ts/60000)===Math.floor(old.ts/60000))row.ts=old.ts
    if(row.end&&Math.floor(row.end/60000)===Math.floor(old.end/60000))row.end=old.end
    item={kind:'edit',row,target:old.id,version:old.version,previous:L.describe(old),confirmOther:old.author!==house.member}
  }
  const save=()=>{
    if(p.data.late!==late)return
    if(!enqueue(p,[item]))return fail('未确认保存，请核对权限和待传记录')
    p.setData({late:keep&&!late.editId?{...late,error:'',savedMsg:'已加入待传，请核对下一条时间'}:null})
  }
  if(item.confirmOther)return confirm(p,'确认更正其他成员的记录？',save)
  save()
}
function saveBatch(p,rows){
  const fail=error=>p.setData({batch:{...p.data.batch,error}})
  if(!valid(p,p.ledger))return fail('请重新核对账号和家庭权限')
  if(breastOnly(p)||!require('../../utils/feeding').allowFormula(p.data.feeding?.mode))return fail('请先核对喂养方式')
  if(!p.data.house?.write||rows.some(r=>r.ts<p.data.house.from||r.ts>clock(p)))return fail('含家庭可记录范围外的时间，请核对')
  if(!enqueue(p,rows.map(r=>({kind:'add',row:{type:'milk',value:r.ml,ts:r.ts}}))))return fail('请核对权限和待传记录')
  p.setData({batch:null})
}
function feedingChange(p,fn){
  const s=p.ledger
  if(!valid(p,s)||!s.me?.write||Date.now()-s.verified>60000)throw Error('请重新核对家庭授权')
  L.open(s.scope).updateFeeding(box=>{
    require('../../utils/feeding').validate({feedingV1:box.feedingV1})
    const row=fn(box,s.scope)
    if(!row)return
    if(!s.me.feedingV1)throw Error('家庭服务尚未更新，输入已保留')
    if(row.ts<s.me.from||row.ts>clock(p))throw Error('时间超出家庭范围')
    const payload={type:'feeding',ts:row.ts,items:row.items}
    if(row.edit){
      const old=s.rows.get(row.id)
      if(!old || old.type!=='feeding'||!detailInfo(p,row.id).canChange||old.version!==row.version)
        throw Error('记录已变化，请重新核对')
      require('../../utils/feeding').checkItems(p.data.feeding?.mode,row.items,old.items)
      if(old.author!==s.me.member)throw Error('请由原记录人更正喂养明细')
      return {kind:'edit',row:payload,target:old.id,version:old.version,previous:L.describe(old)}
    }
    return {kind:'add',row:payload}
  })
  render(p)
  refresh(p)
}
function restoreDeleted(p,u){
  if(p.ledger?.scope===u.scope&&enqueue(p,[{kind:'restore',target:u.id,version:u.version,confirmOther:true}]))p.setData({undo:null})
}
module.exports={clock,restoreDeleted,feedingChange,methods,show,hide,bind,render,careData,detailInfo,changeDetail,saveCare,saveBatch}
