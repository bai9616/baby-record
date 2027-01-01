const crypto=require('crypto')
const id=()=>crypto.randomBytes(16).toString('hex')
const digest=s=>crypto.createHash('sha256').update(s).digest('hex')
function check(ok,userMessage='操作未获授权，请刷新'){
  if(!ok)throw Object.assign(Error(userMessage),{userMessage})
}
function clean(row,from,now){
  const {type,ts}=row||{}
  check(Number.isSafeInteger(ts)&&ts>=from&&ts<=now,'记录时间超出共享范围')
  if(row.familyNote!==undefined)check(typeof row.familyNote==='string'&&row.familyNote.length<=500,'备注最多500字')
  const note=row.familyNote?{familyNote:row.familyNote}:{}
  if(type==='feeding'){
    check(Array.isArray(row.items)&&row.items.length>0&&row.items.length<=20)
    const items=row.items.map(i=>{
      check(i && typeof i==='object')
      const {method,leftMs,rightMs,ml}=i
      if(method==='direct'){
        check([leftMs,rightMs].every(x=>Number.isSafeInteger(x)&&x>=0)&&leftMs+rightMs>0&&leftMs+rightMs<=43200000)
        return {method,leftMs,rightMs}
      }
      check(['formula','bottle'].includes(method)&&Number.isInteger(ml)&&ml>0&&ml<=2000)
      return {method,ml}
    })
    return {type,ts,items}
  }
  if(['readyMilk','water','expressed'].includes(type)){
    check(Number.isInteger(row.value)&&row.value>0&&row.value<=2000,'请核对毫升数')
  }else if(type==='food'){
    check(typeof row.value==='string'&&row.value.trim()&&row.value.length<=500,'请核对辅食内容')
  }else if(type==='milk'){
    check(row.value===null||Number.isInteger(row.value)&&row.value>0&&row.value<=2000,'请核对奶量')
  }else if(type==='breast'){
    check(Number.isInteger(row.value)&&row.value>0&&row.value<=720,'请核对亲喂分钟')
  }else if(type==='diaper'){
    check(['尿湿','便便','混合'].includes(row.value),'请核对尿布类型')
  }else{
    check(type==='sleep'&&(row.end===null||Number.isSafeInteger(row.end)&&row.end>ts&&row.end<=now),'请核对睡眠起止')
    return {...note,type,ts,end:row.end}
  }
  return {...note,type,ts,value:row.value}
}
async function mutate(tx,g,m,e,now){
  check(m.role!=='viewer'&&!g.stopped)
  const {opId,kind,target,version}=e
  check(typeof opId==='string'&&/^[a-zA-Z0-9_-]{8,90}$/.test(opId),'无效请求编号')
  const key='receipt:'+digest([g.id,m.id,opId].join(':'))
  const signature=digest(JSON.stringify([kind,target,version,e.row,e.end,e.confirmOther]))
  const receipt=await tx.get(key)
  if(receipt){
    check(receipt.signature===signature,'相同请求编号的内容已变化')
    return receipt.result
  }
  const old=g.rows.find(r=>r.id===target)
  const added=kind==='add'
  if(!added){
    check(old&&old.ts>=m.from&&(kind==='restore'?old.deleted===true:!old.deleted)&&version===old.version,'记录已变化或撤销，请核对')
    if(kind!=='finish'&&old.author!==m.id)check(m.role!=='writer'&&e.confirmOther===true,'修改他人记录需确认')
  }
  let r
  if(added||kind==='edit'){
    const row=clean(e.row,m.from,now)
    if(!added)check(old.type===row.type&&!old.review,'请先核对记录')
    r={...(!added&&old.familyNote&&e.row.familyNote===undefined?{familyNote:old.familyNote}:{}),...row,id:added?id():old.id,author:added?m.id:old.author,name:added?m.name:old.name}
    if(row.type==='sleep'){
      if(!added)check((old.end===null)===(row.end===null),'请使用接力结束计时')
      if(row.end)r.endedBy=old?.endedBy||m.name
    }else{
      r.review=row.type!=='feeding'&&g.rows.some(x=>x.id!==r.id&&!x.deleted&&!x.review&&x.type===r.type&&
        x.value===r.value&&x.ts>=m.from&&Math.abs(x.ts-r.ts)<=300000)
      if(!added)check(!r.review,'更正与已有记录相似，请核对')
    }
  }else{
    r={...old}
    if(kind==='finish'){
      check(r.type==='sleep'&&r.end===null,'睡眠已结束')
      r.end=e.end
      check(Number.isSafeInteger(r.end),'结束时间无效')
      clean(r,m.from,now)
      r.endedBy=m.name
    }else if(kind==='undo'){
      r.deleted=true
      r.undoBy=m.id
      r.undoUntil=now+60000
    }else if(kind==='restore'){
      check(r.undoBy===m.id&&r.undoUntil>=now&&!r.review,'撤销已失效')
      check(!g.rows.some(x=>x.id!==r.id&&!x.deleted&&!x.review&&x.type===r.type&&x.value===r.value&&x.ts===r.ts),'已有相同记录')
      delete r.undoBy
      delete r.undoUntil
      r.deleted=false
    }
    else{
      check(r.review&&(kind==='same'||kind==='distinct'),'请核对重复项')
      r.review=false
      r.deleted=kind==='same'
    }
  }
  if(r.type==='sleep'&&!r.deleted){
    check(!g.rows.some(x=>!x.deleted&&x.id!==r.id&&x.type==='sleep'&&
      x.ts<(r.end||Infinity)&&r.ts<(x.end||Infinity)),'睡眠时段重叠，或已有进行中的计时')
  }
  Object.assign(r,{version:added?1:old.version+1,editor:m.name,seq:++g.seq})
  if(added)g.rows.push(r)
  else g.rows[g.rows.indexOf(old)]=r
  const result={id:r.id,version:r.version,seq:r.seq,review:!!r.review}
  await tx.set(key,{signature,result})
  return result
}
module.exports={id,digest,check,mutate,clean}
