function allowFormula(mode,original,kind='奶粉'){
  if(!['奶粉','水奶'].includes(kind))return true
  return mode==='formula'||mode==='mixed'||original===kind
}
function checkItems(mode,items,original){
  if(items?.some(x=>x.method==='formula')&&!allowFormula(mode,original?.some(x=>x.method==='formula')?'奶粉':null))
    throw Error(mode==='breast'?'纯母乳模式不能补录奶粉，请先切换喂养方式':'请先设置喂养方式')
}
const modes = ['formula','breast','mixed']
const sides = ['L','R']
function check(ok) {
  if (!ok) throw Error('请核对喂养数据与计时状态')
}
function state(db,id,stage,write=false) {
  check(typeof id==='string' && id && typeof stage==='string' && stage)
  const key=JSON.stringify([id,stage])
  const all=db.feedingV1===undefined ? {} : db.feedingV1
  check(all && typeof all==='object' && !Array.isArray(all))
  const s=all[key]===undefined ? {status:'unset',amounts:{}} : all[key]
  check(s && ['unset','skipped','done'].includes(s.status) && s.amounts && typeof s.amounts==='object' && !Array.isArray(s.amounts))
  if(write) {
    db.feedingV1=all
    all[key]=s
  }
  return s
}
function view(db,id,stage='born') {
  const s=state(db,id,stage)
  const old=(db.records||[]).filter(r=>r.type==='feed' && (r.babyId||'local')===id && !['辅食','喝水'].includes(r.kind))
  const formula=old.some(r=>(!r.kind || r.kind==='奶粉') && !r.items || r.items?.some(i=>i.method==='formula'))
  const breast=old.some(r=>['母乳','母乳瓶喂'].includes(r.kind) || r.items?.some(i=>i.method!=='formula'))
  const remembered=old.filter(r=>!r.kind||r.kind==='奶粉').filter(r=>!r.mlMissing&&+r.ml>0).sort((a,b)=>b.ts-a.ts)[0]
  const mode=s.mode || (breast ? formula?'mixed':'breast' : formula || id==='local' && db.lastFeedMl>0?'formula':null)
  const status=s.status==='unset' && mode && stage==='born'?'done':s.status
  return {status,mode,stage,birth:db.baby?.birth||"",lastMethod:s.lastMethod||null,lastSide:s.lastSide||null,
    amounts:{...(remembered?{formula:+remembered.ml}:{}),...s.amounts,...(id==="local" && db.lastFeedMl>0?{formula:db.lastFeedMl}:{})},
    timer:s.timer?{...s.timer}:null}
}
function configure(db,id,stage,mode) {
  check(mode===null || modes.includes(mode))
  const s=state(db,id,stage,true)
  s.status=mode===null?'skipped':'done'
  if(mode) s.mode=mode
  return view(db,id,stage)
}
function tick(db,id,action,side,now=Date.now()) {
  const s=state(db,id,'born',true)
  check(Number.isSafeInteger(now) && now>0)
  if(action==='start') {
    check(!s.timer && sides.includes(side))
    s.timer={start:now,at:now,side,leftMs:0,rightMs:0,phase:'running'}
  } else {
    const t={...s.timer}
    check(now>=t.at && sides.includes(t.side) && ['running','paused'].includes(t.phase))
    if(t.phase==='running') t[t.side==='L'?'leftMs':'rightMs']+=now-t.at
    if(action==='switch') {
      check(sides.includes(side) && side!==t.side)
      t.side=side
      t.phase='running'
    } else if(action==='pause' && t.phase==='running') t.phase='paused'
    else if(action==='resume' && t.phase==='paused') t.phase='running'
    else if(action==='finish') t.phase='finished'
    else check(false)
    t.at=now
    s.timer=t
  }
  return {...s.timer}
}
function clean(items) {
  check(Array.isArray(items) && items.length && items.length<=20)
  return items.map(({method,leftMs,rightMs,ml})=>{
    if(method==='direct') {
      check([leftMs,rightMs].every(x=>Number.isSafeInteger(x)&&x>=0) && leftMs+rightMs>0 && leftMs+rightMs<=43200000)
      return {method,leftMs,rightMs}
    }
    check(['formula','bottle'].includes(method) && Number.isInteger(ml) && ml>0 && ml<=2000)
    return {method,ml}
  })
}
function summary(records) {
  let count=0,ml=0,leftMs=0,rightMs=0,legacy=0
  for(const r of records) {
    if(r.type!=='feed'||['辅食','喝水'].includes(r.kind)||r.deleted||r.review)continue
    count++
    if(r.items!==undefined) for(const i of clean(r.items)) {
      leftMs+=i.leftMs||0
      rightMs+=i.rightMs||0
      ml+=i.ml||0
    }
    else if(r.kind==='母乳') legacy+=+r.minutes||0
    else if(!r.mlMissing && +r.ml>0) ml+=+r.ml
  }
  return {count,ml:ml||null,leftMs,rightMs,minutes:legacy+(leftMs+rightMs)/60000}
}
function record(id,ts,items) {
  check(typeof id==='string' && id && Number.isSafeInteger(ts) && ts>0)
  items=clean(items)
  const kind=items.length>1?'混合喂养':{direct:'母乳',formula:'奶粉',bottle:'母乳瓶喂'}[items[0].method]
  const {ml,minutes}=summary([{type:'feed',items}])
  return {id,type:'feed',ts,kind,items,ml,minutes}
}
function discardTimer(db,id,start) {
  const s=state(db,id,'born')
  check(s.timer && s.timer.start===start && s.timer.phase==='finished')
  delete s.timer
}
function commit(db,id,event) {
  const s=state(db,id,'born',true)
  const t=event.useTimer?s.timer:null
  if(event.useTimer) check(t && t.phase==='finished')
  if(t && event.ts!==undefined)check(event.ts===t.start)
  const direct=event.correction || t
  if(event.correction)check(t && (t.leftMs+t.rightMs===0 || t.leftMs+t.rightMs>7200000))
  const items=t?[{method:'direct',leftMs:direct.leftMs,rightMs:direct.rightMs},...(event.items||[])]:event.items
  const r=record(event.id,t?t.start:event.ts,items)
  check(r.ts<=Date.now())
  const index=db.records.findIndex(x=>x.id===r.id)
  if(event.edit) {
    const old=db.records[index]
    check(old && old.type==='feed' && old.items && (old.babyId||'local')===id && !t)
    db.records[index]={...old,...r}
    return
  }
  check(index===-1)
  if(id!=='local') r.babyId=id
  db.records.push(r)
  for(const i of r.items) {
    if(i.ml) s.amounts[i.method]=i.ml
    if(i.method==='formula' && id==='local') db.lastFeedMl=i.ml
  }
  s.lastMethod=r.items[0].method
  if(t) {
    s.lastSide=t.side
    delete s.timer
  }
}
function validate(db) {
  if(db.feedingV1!==undefined) {
    check(db.feedingV1 && typeof db.feedingV1==='object' && !Array.isArray(db.feedingV1))
    for(const key of Object.keys(db.feedingV1)){
      const [id,stage]=JSON.parse(key)
      check(JSON.stringify([id,stage])===key)
      const s=state(db,id,stage)
      if(s.mode!==undefined)check(modes.includes(s.mode))
      if(s.status==='done')check(s.mode)
      const t=s.timer
      if(t!==undefined)check(t && sides.includes(t.side) && ['running','paused','finished'].includes(t.phase)
        && [t.start,t.at,t.leftMs,t.rightMs].every(n=>Number.isSafeInteger(n)&&n>=0)
        && t.start>0 && t.at-t.start>=t.leftMs+t.rightMs)
    }
  }
  for(const r of db.records||[])if(r.type==='feed' && r.items!==undefined)clean(r.items)
}
module.exports={allowFormula,checkItems,discardTimer,validate,view,configure,tick,summary,record,commit,clean}