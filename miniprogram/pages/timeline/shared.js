const auth=require('../../utils/session')
const mode=require('../../utils/accountMode')
const L=require('../../utils/sharedLedger')
const quickBlank={pendingFeed:0,pendingDiaper:'',pendingFeedDay:'',pendingDiaperDay:'',customFeed:'',showCustom:false,
  editingPresets:false,milkReview:null,undo:null,summary:null,selectedDay:'',lastFeedMl:0,sleeping:false,sleepingDur:'',lastWake:'',daySleep:'',sleepToday:'',lastFeed:'',isToday:true,feedPresets:[],quickStyle:{},sharedForm:false}
const blank={pendingCount:0,canStartSharing:false,sharedBabyName:'',sharedMode:false,house:null,sharedError:'',sharedFrom:'',sharedView:null,sharedDraft:'',sharedEdit:null,
  sharedType:'milk',sharedPresets:[],sharedLast:0,sharedOrder:[],sharedDiaper:'',sharedFold:false,
  sharedQueue:[],sharedBusy:false,sharedDay:'',sharedTime:'',sharedPaused:0}
const valid=(p,s)=>s&&p.ledger===s&&s.token===auth.token()
function clock(p){
  const s=p.ledger
  return s?.serverTime?s.serverTime+Math.max(0,Date.now()-s.verified):Date.now()
}
function hide(p){
  p.setup=null
  if(!p.ledger&&!p.data.sharedMode)return
  clearInterval(p.poll)
  p.ledger=null
  p.setData({...blank,...(p.localQuick||{})})
  p.localQuick=null
}
function lock(p,message){
  hide(p)
  p.setData({sharedMode:true,sharedError:message})
}
function render(p){
  const s=p.ledger
  if(!valid(p,s)||!s.me)return
  const q=L.open(s.scope).read()
  const today=L.day(clock(p))
  if(today!==p.data.sharedToday){
    const follow=p.data.sharedDay===p.data.sharedToday&&!p.data.sharedEdit&&!p.data.sharedTime&&!p.data.sharedDraft&&!p.data.sharedDiaper
    p.setData({sharedToday:today,...(follow?{sharedDay:today}:{})})
  }
  if(s.me.endDay&&p.data.sharedDay>s.me.endDay)p.setData({sharedDay:s.me.endDay})
  const sharedQueue=q.items.map(x=>{
    const latest=s.rows.get(x.target)
    const conflict=x.target&&x.version!==latest?.version
    const text=x.row?L.dateTime(x.row.ts)+' '+L.describe(x.row):
      ({finish:'结束睡眠',undo:'撤销',same:'合并重复',distinct:'保留两笔'})[x.kind]
    return {id:x.opId,text,previous:x.previous||'',conflict:!!conflict,
      latest:latest?L.describe(latest):'已撤销或不可见',canRetry:!!(conflict&&latest&&x.kind==='edit')}
  })
  const rows=[...s.rows.values()]
  const mine=rows.filter(x=>x.type==='milk'&&x.value&&!x.review&&x.author===s.me.member).sort((a,b)=>b.seq-a.seq)
  const presets=[...new Set([...mine.map(x=>x.value),60,90,120,150,180])].slice(0,5)
  const sharedView=L.view(rows,p.data.sharedDay,s.me)
  const minutes=n=>Math.floor(n/60)+'小时'+n%60+'分'
  const last=rows.filter(x=>!x.deleted&&!x.review&&['milk','breast'].includes(x.type)&&x.ts<=clock(p)).sort((a,b)=>b.ts-a.ts)[0]
  const timer=sharedView.timer
  const dur=minutes(sharedView.today.sleep)
  p.setData({selectedDay:p.data.sharedDay,isToday:p.data.sharedDay===today,
    feedPresets:presets,lastFeedMl:mine[0]?.value||0,daySleep:dur,sleepToday:dur,sleeping:!!timer,
    sleepingDur:timer?minutes(Math.max(0,Math.floor((clock(p)-timer.ts)/60000))):'',
    lastFeed:last?L.dateTime(last.ts)+' · '+L.describe(last):'暂无',
    summary:{feedMl:sharedView.today.milk,feedCount:sharedView.today.feeds,diaperTotal:sharedView.today.diapers,missingMl:sharedView.today.unknown},
    pendingCount:(s.me.members||[]).filter(x=>x.role==='pending').length,house:s.me,sharedFrom:L.dateTime(s.me.from),sharedPaused:q.paused?L.dateTime(q.paused):'',
    sharedPresets:presets,sharedLast:mine[0]?.value||0,
    sharedQueue,sharedView})
}
async function refresh(p){
  const s=p.ledger
  if(!valid(p,s))return
  if(s.busy){s.again=true;return}
  s.busy=true
  p.setData({sharedBusy:true})
  try{
    await L.sync(s,()=>valid(p,s))
    if(!valid(p,s))return
    render(p)
    p.setData({sharedError:s.problem||''})
  }catch(err){
    if(!valid(p,s))return
    if(err.renewed)return show(p)
    if(err.setup){
      lock(p,'')
      p.setup={scope:err.setup,token:s.token}
      p.setData({canStartSharing:true,sharedBabyName:err.suggestion||''})
      return
    }
    if(err.locked||!s.verified||Date.now()-s.verified>60000||/授权|登录|切换|暂停/.test(err.message)){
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
function show(p){
  if(!mode.enabled)return false
  p.setData({accountFeature:true})
  if(!auth.selected()||!auth.token())return false
  p.clearSleepTimer?.()
  hide(p)
  p.localQuick={}
  for(const k of Object.keys(quickBlank))p.localQuick[k]=p.data[k]??quickBlank[k]
  const s=p.ledger={rows:new Map(),cursor:0,token:auth.token()}
  const sharedOrder=require('../../utils/quickOrder').read().map(k=>({key:k==='feed'?'milk':k,title:({feed:'喂奶',sleep:'睡眠',diaper:'尿布'})[k]}))
  const order=require('../../utils/quickOrder')
  p.setData({...blank,...quickBlank,quickStyle:order.layout(order.read()),sharedOrder,sharedMode:true,sharedDay:L.day(Date.now()),sharedToday:L.day(Date.now())})
  refresh(p)
  p.poll=setInterval(()=>{
    if(!valid(p,s)||Date.now()-(s.verified||s.started)>60000)return lock(p,'请重新核对家庭授权')
    refresh(p)
  },8000)
  s.started=Date.now()
  return true
}
function enqueue(p,items){
  const s=p.ledger
  if(!valid(p,s)||!s.me?.write||Date.now()-s.verified>60000)return lock(p,'请重新核对家庭授权')
  try{
    L.open(s.scope).add(items)
    p.setData({sharedForm:false,pendingFeed:0,pendingDiaper:'',customFeed:'',showCustom:false,sharedDraft:'',sharedEdit:null,sharedTime:'',sharedError:'',sharedDiaper:''})
    render(p)
    refresh(p)
  }catch(_){p.setData({sharedError:'待传保存未确认，请检查空间并核对后重试'})}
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
function confirm(p,content,fn){
  const s=p.ledger
  wx.showModal({title:'核对家庭记录',content,success:r=>{if(r.confirm&&valid(p,s))fn()}})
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
  openShared(){
    if(!auth.token())return wx.switchTab({url:'/pages/me/me'})
    auth.select(true);show(this)
  },
  localOnly(){
    const leave=()=>{hide(this);auth.select(false);this.onShow()}
    if(this.data.sharedEdit||this.data.sharedDraft||this.data.sharedDiaper)return confirm(this,'放弃未保存的填写内容，返回本机？',leave)
    leave()
  },
  sharedRefresh(){if(this.ledger)refresh(this);else show(this)},
  sharedDate(e){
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
    if(kind==='edit'){
      this.setData({sharedForm:true,sharedEdit:{...row,mine},sharedDay:L.day(row.ts),sharedTime:'',sharedType:row.type,
        sharedDiaper:row.type==='diaper'?row.value:'',
        sharedDraft:row.type==='diaper'?'':row.type==='sleep'?String(Math.round((row.end-row.ts)/60000)):String(row.value??'')})
      wx.pageScrollTo?.({selector:'#shared-form',duration:180})
      return
    }
    const item={kind,target:id,version:row.version,confirmOther:!mine}
    if(kind==='finish')item.end=clock(this)
    confirm(this,({finish:'确认结束这次睡眠？',undo:'撤销 '+row.name+' 的这笔记录？',
      same:'确认是同一次，仅计一笔？',distinct:'确认是两次，分别统计？'})[kind],()=>enqueue(this,[item]))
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
function openForm(p,type){
  if(!p.data.house?.write)return
  p.setData({sharedForm:true,sharedType:type,sharedTime:'',sharedDraft:'',sharedDiaper:'',sharedEdit:null},
    ()=>wx.pageScrollTo?.({selector:'#shared-form',duration:160}))
}
function quickSave(p,type,value){
  if(!p.data.house?.write||p.data.sharedEdit)return
  if(!p.data.isToday){
    openForm(p,type)
    p.setData(type==='diaper'?{sharedDiaper:value}:{sharedDraft:String(value??'')})
    return
  }
  p.setData({sharedTime:''})
  try{submit(p,type,value)}catch(err){p.setData({sharedError:err.message})}
}
const scoped={
  pickDay(e){this.setData({pendingFeed:0,pendingDiaper:''});this.sharedDate(e)},
  backToday(){this.pickDay({detail:{value:this.data.sharedToday}})},
  openDetail(){wx.pageScrollTo?.({selector:'#family-details',duration:160})},
  openLate(e){openForm(this,e.currentTarget.dataset.tab==='sleep'?'sleep':'milk')},
  openBatch(){openForm(this,'batch')},
  chooseFeed(e){this.setData({pendingFeed:+e.currentTarget.dataset.ml,pendingFeedDay:this.data.selectedDay})},
  cancelFeed(){this.setData({pendingFeed:0})},
  confirmFeed(){if(this.data.pendingFeed&&this.data.pendingFeedDay===this.data.selectedDay)quickSave(this,'milk',this.data.pendingFeed)},
  toggleCustom(){this.setData({showCustom:!this.data.showCustom})},
  onInput(e){this.setData({customFeed:e.detail.value})},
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
      if(this.data.sharedMode)return fn.call(this,e)
      if(local)return local.call(this,e)
    }
  }
  return page
}
module.exports={methods,show,hide,bind}
