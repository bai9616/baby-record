const auth=require('./session')
const DAY=86400000
const stamp=ts=>new Date(ts+28800000).toISOString()
const day=ts=>stamp(ts).slice(0,10)
const time=ts=>stamp(ts).slice(11,16)
const dateTime=ts=>day(ts)+' '+time(ts)
const start=date=>Date.parse(date+'T00:00:00+08:00')
const types={...require('./drinks').labels,feeding:'喂养',food:'辅食',milk:'奶粉',breast:'亲喂',diaper:'尿布',sleep:'睡眠'}
function describe(r){
  if(r.type==='feeding')return require('./store').recordTitle({type:'feed',items:r.items})
  const value=require('./drinks').labels[r.type]?r.value+' mL':r.type==='milk'?(r.value===null?'未记奶量':r.value+' mL'):
    r.type==='breast'?require('./recordDisplay').fmt(r.value):r.type==='sleep'?(r.end?'至 '+dateTime(r.end):'计时中'):r.value
  return types[r.type]+' · '+value
}
function summary(rows,from,to){
  const s={milk:0,unknown:0,feeds:0,breast:0,diapers:0,sleep:0}
  for(const r of rows){
    if(r.deleted||r.review)continue
    if(r.type==='sleep'){
      if((r.local||r.archived)&&r.legacyMinutes!==undefined){
        // A duration-only legacy entry belongs entirely to its recorded day.
        if(r.ts>=from&&r.ts<to)s.sleep+=r.legacyMinutes*60000
      }else if(r.end)s.sleep+=Math.max(0,Math.min(r.end,to)-Math.max(from,r.ts))
    }else if(r.ts>=from&&r.ts<to){
      if(r.type==='diaper')s.diapers++
      else{
        if(r.type==='food'||r.type==='water')continue
        s.feeds++
        if(r.type==='feeding'){
          const f=require('./feeding').summary([{type:'feed',items:r.items}])
          s.breast+=f.minutes
          s.milk+=f.ml||0
        }else if(r.type==='breast')s.breast+=r.value
        else if(r.value===null)s.unknown++
        else s.milk+=r.value
      }
    }
  }
  s.sleep=Math.round(s.sleep/60000)
  return s
}
function view(rows,date,me){
  const from=start(date),to=from+DAY
  const list=rows.filter(x=>!x.deleted).sort((a,b)=>b.ts-a.ts)
  const latest=type=>list.find(x=>!x.review&&type.includes(x.type))
  const handover=[latest(['milk','readyMilk','expressed','breast','feeding']),latest(['diaper']),latest(['sleep'])].filter(Boolean)
    .map(x=>dateTime(x.ts)+' '+describe(x)+' · '+x.name)
  const details=list.filter(x=>x.ts<to&&(x.ts>=from||x.type==='sleep'&&x.legacyMinutes===undefined&&(!x.end||x.end>from)))
    .map(x=>({...x,when:dateTime(x.ts),text:describe(x),mine:x.author===me.member}))
  return {details,pending:details.filter(r=>r.review),handover,today:summary(list,from,to),week:summary(list,to-7*DAY,to),
    month:summary(list,start(date.slice(0,7)+'-01'),to),timer:list.find(x=>x.type==='sleep'&&!x.end)||null}
}
function prefix(){
  return 'tj-outbox:'+require('./localScope').current()+':'
}
// Keep malformed rows in the original box. Never replay them, or rewrite
// an unreadable box as empty. Only an explicit, matching discard removes one.
function usable(item){
  if(!item||typeof item.opId!=='string'||!/^[a-zA-Z0-9_-]{8,90}$/.test(item.opId))return false
  const {kind,row,target,version}=item
  if(kind!=='add'&&(!target||!Number.isSafeInteger(version)))return false
  if(kind!=='add'&&kind!=='edit')return !row&&(['undo','restore','same','distinct'].includes(kind)||kind==='finish'&&Number.isSafeInteger(item.end))
  if(!row||!Number.isSafeInteger(row.ts)||!Number.isFinite(new Date(row.ts+28800000).getTime()))return false
  if(row.familyNote!==undefined&&(typeof row.familyNote!=='string'||row.familyNote.length>500))return false
  const {type,value}=row
  if(type==='feeding'){
    try{require('./feeding').clean(row.items);return true}catch(_){return false}
  }
  if(type==='sleep')return row.end===null||Number.isSafeInteger(row.end)&&row.end>row.ts
  if(type==='food')return typeof value==='string'&&!!value.trim()&&value.length<=500
  if(type==='diaper')return ['尿湿','便便','混合'].includes(value)
  if(type==='milk'&&value===null)return true
  return ['milk','breast','readyMilk','water','expressed'].includes(type)&&Number.isInteger(value)&&value>0&&value<=(type==='breast'?720:2000)
}
function open(scope){
  const key=prefix()+scope
  function raw(){
    const box=wx.getStorageSync(key)
    if(box===''||box===undefined)return {items:[],paused:0}
    if(!box||!Array.isArray(box.items))throw Error('待传数据异常，已停止写入')
    return box
  }
  function inspect(){
    const box=raw(),items=[],isolated=[],ids=new Set(),duplicates=new Set()
    for(const item of box.items){
      if(ids.has(item?.opId))duplicates.add(item?.opId)
      ids.add(item?.opId)
    }
    box.items.forEach((item,index)=>{
      if(usable(item)&&!duplicates.has(item.opId))items.push(item)
      else isolated.push({index,blocked:!!item?.opId&&duplicates.has(item.opId),snapshot:JSON.stringify(item)})
    })
    return {box:{...box,items},isolated}
  }
  function read(){return inspect().box}
  function discardIsolated(entry){
    const box=raw()
    if(!entry||!inspect().isolated.some(e=>!e.blocked&&e.index===entry.index)||entry.index>=box.items.length||JSON.stringify(box.items[entry.index])!==entry.snapshot)
      throw Error('待传项已变化，请刷新')
    box.items.splice(entry.index,1)
    save(box)
  }
  function save(box){
    wx.setStorageSync(key,box)
    if(JSON.stringify(raw())!==JSON.stringify(box))throw Error('待传保存未确认')
    return box
  }
  function add(batch){
    const box=raw()
    for(const row of batch)box.items.push({...row,opId:Date.now().toString(36)+'_'+Math.random().toString(36).slice(2)+'_'+box.items.length})
    return save(box)
  }
  function drop(id){
    const box=raw()
    box.items=box.items.filter(x=>x?.opId!==id)
    return save(box)
  }
  function updateFeeding(fn){
    const box=JSON.parse(JSON.stringify(raw()))
    const item=fn(box)
    if(item)box.items.push({...item,opId:Date.now().toString(36)+'_'+Math.random().toString(36).slice(2)+'_'+box.items.length})
    save(box)
  }
  return {read,inspect,discardIsolated,add,drop,updateFeeding,pause:paused=>save({...raw(),paused})}
}
async function sync(state,valid,status){
  const me=status?.scope?status:await auth.request('status',{startup:'timeline'})
  if(!valid())return
  if(!me.member||me.stopped||!me.baby||!me.scope||state.scope&&state.scope!==me.scope){
    const message=me.stopped?'家庭共享已暂停，请由所有者恢复':
      !me.member?({none:'请先在成员管理中创建或加入家庭',pending:'正在等待家人批准',offered:'请到成员管理确认加入',legacy:'请到成员管理核对旧家庭'}[me.role]||'请核对家庭身份'):
      !me.baby?(me.owner?'开启宝宝共享后即可记录':'请等待家庭所有者开启宝宝共享，开启后点刷新'):
      '家庭权限已更新，请刷新'
    throw Object.assign(Error(message),{locked:true,removed:me.role==='none'&&!me.member,
      suggestion:me.owner&&!me.baby?auth.babySuggestion(me):'',
      setup:me.member&&me.owner&&!me.stopped&&!me.baby?me.scope:'',
      renewed:!!(me.member&&me.member===state.me?.member&&me.baby&&!me.stopped&&me.scope&&state.scope!==me.scope)})
  }
  state.me=me
  state.scope=me.scope
  state.verified=Date.now()
  state.serverTime=Number.isSafeInteger(me.serverTime)?me.serverTime:state.verified
  await require('./pastView').load(state,me,valid)
  if(!valid())return
  const queue=open(me.scope)
  const box=queue.read()
  state.problem=''
  const cache=require('./familyReadCache')
  if(!state.cursor&&!box.items.length){
    const rows=cache.read(me)
    if(rows){state.rows=new Map(rows.map(r=>[r.id,r]));state.cursor=me.seq}
  }
  if(!box.items.length&&me.seq===state.cursor)return
  if(me.write&&!box.paused){
    for(const item of box.items){
      if(!valid()||queue.read().paused)return
      try{
        if(!me.drinksV1&&require('./drinks').labels[item.row?.type]){
          state.problem='家庭服务尚未更新，饮用记录已保留在待传列表'
          break
        }
        if(item.row?.type==='feeding'&&!me.feedingV1){
          state.problem='家庭服务尚未更新，喂养已保留在待传列表'
          break
        }
        if(!me.careForm&&(item.row?.familyNote||item.row?.type==='food')){
          state.problem='家庭服务未更新，含辅食或家庭备注的记录已保留在待传列表'
          break
        }
        const {previous,...payload}=item
        const receipt=await auth.request('record',{...payload,scope:me.scope})
        if(item.kind==='add'&&receipt?.id&&!receipt.review)state.saved=receipt
        if(item.kind==='undo'&&receipt?.id)state.restore=receipt
      }catch(err){
        state.problem=err.message
        if(/授权|登录|切换|暂停|连不上|暂时不可用/.test(err.message))throw err
        break
      }
      if(!valid())return
      queue.drop(item.opId)
    }
  }
  let initial=!state.cursor&&!box.items.length?me.initialCare:null
  do{
    const r=initial||await auth.request('pull',{scope:me.scope,cursor:state.cursor})
    if(!valid())return
    initial=null
    if(r.more&&r.cursor<=state.cursor)throw Error('记录未读完，请重试')
    for(const row of r.rows){
      if(row.deleted)state.rows.delete(row.id)
      else state.rows.set(row.id,row)
    }
    state.cursor=r.cursor
    if(!r.more)break
  }while(valid())
  if(valid())cache.save(me,[...state.rows.values()],state.cursor)
}
module.exports={view,summary,open,sync,day,time,dateTime,start,describe,DAY,prefix}
