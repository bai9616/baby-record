const V = require("./vaccinePlan")
const S=require('./store')
const labels=['备孕','孕期','出生','婴儿期','幼儿期','学龄前']
const stage=i=>i===0?'prep':i===1?'preg':'born'
function current(db){
  if(Number.isInteger(db.stop)&&stage(db.stop)===db.stage)return db.stop
  return db.stage==='born'?3:db.stage==='preg'?1:db.records.length?0:-1
}
function dayOf(ts){
  const t=new Date(ts)
  return t.getFullYear()+'-'+S.pad(t.getMonth()+1)+'-'+S.pad(t.getDate())
}
function age(d,b){
  if(!b)return ''
  if(d<b)return '出生前'
  const n=Math.round((Date.parse(d+'T00:00:00Z')-Date.parse(b+'T00:00:00Z'))/86400000)+1
  return '出生第 '+n+' 天'
}
function group(db,family){
  const groups={}
  const get=d=>groups[d]||(groups[d]={date:d,age:age(d,db.baby.birth),pics:[],logs:[],plans:[]})
  for(const r of db.records.slice().sort((a,b)=>b.ts-a.ts)){
    if(family&&!(r.photoPath&&r.family===true))continue
    const day=get(r.photoDate||dayOf(r.ts))
    if(r.photoPath){
      const p={id:r.id,path:r.photoPath,story:r.story||''}
      if(!family)Object.assign(p,{time:r.photoTime==null?S.fmtTime(r.ts):r.photoTime,place:r.place||'',shared:!!r.family})
      day.pics.push(p)
    }
    if(!family && r.type!=='photo')day.logs.push(S.fmtTime(r.ts)+'  '+S.recordTitle(r))
  }
  if(!family){
    for(const e of V.events(db)){
      if(e.done)get(e.date).logs.push("已接种 · "+e.name)
      else if(db.vaccinePlan || e.kind==="custom")get(e.date).plans.push(e.name)
    }
    for(const [id,,name] of S.CHECKUP_NODES)if(db.checkupsDone[id]?.date)get(db.checkupsDone[id].date).logs.push('体检 · '+name)
  }
  return groups
}
function calendar(ym,groups){
  const [y,m]=ym.split('-').map(Number)
  const lead=(new Date(y,m-1,1).getDay()+6)%7
  const cells=Array.from({length:lead},(_,i)=>({key:'empty'+i}))
  for(let n=1;n<=new Date(y,m,0).getDate();n++){
    const d=ym+'-'+S.pad(n),g=groups[d]
    cells.push({key:d,date:d,n,pic:g?.pics[0]?.path||'',plan:!!g?.plans.length,log:!!g?.logs.length})
  }
  return cells
}
function addDays(d,n){const t=new Date(d+'T00:00:00');t.setDate(t.getDate()+n);return dayOf(t)}
// 阶段日期范围 [from,to]（含两端）。婴儿期到周岁当天，幼儿期周岁次日到3岁当天。
function stageRange(db,stop){
  const b=db.baby.birth
  if(stop===2)return b?[b,b]:[null,null]
  if(!b)return stop===0?['0000-01-01',db.due?addDays(db.due,-281):'9999-12-31']:[db.due?addDays(db.due,-280):'0000-01-01','9999-12-31']
  if(stop===0)return ['0000-01-01',addDays(b,-281)]
  if(stop===1)return [addDays(b,-280),addDays(b,-1)]
  const at=m=>dayOf(S.addMonths(b,m))
  if(stop===3)return [b,addDays(at(12),-1)]
  if(stop===4)return [at(12),addDays(at(36),-1)]
  return [at(36),addDays(at(72),-1)]
}
// R-029-01 历史补录范围 = 阶段范围 ∩ 截至今天；空区间（未来阶段）返回 null。
// stop 是浏览站点（非持久当前站），时光页与记录表单共用同一口径重算。
function histRange(db,stop,today){
  const [from,to]=stageRange(db,stop)
  const hi0=today||S.todayStr()
  const lo=from&&from>'0000-01-01'?from:'0000-01-01'
  const hi=to&&to<hi0?to:hi0
  return lo<=hi?[lo,hi]:null
}
// R-021 删除单张照片的计划：独立照片记录整条删；里程碑等记录只去掉照片字段保留文字。
// 文件仅在没有其他记录共用同一路径时才删。返回 {records, fileToDelete}，原 db 不变。
function planPhotoDelete(db,id){
  const rec=db.records.find(r=>r.id===id)
  if(!rec||!rec.photoPath)return null
  const shared=db.records.some(r=>r.id!==id&&r.photoPath===rec.photoPath)
  let records
  if(rec.type==='photo')records=db.records.filter(r=>r.id!==id)
  else records=db.records.map(r=>{
    if(r.id!==id)return r
    const c={...r};delete c.photoId;delete c.photoPath;delete c.photoHash;delete c.photoDate;delete c.photoTime;delete c.family
    return c
  })
  return {records,fileToDelete:shared?null:rec.photoPath}
}
// Six confirmed stage filters remain unchanged. Older children can still browse prior entries.
function browseRange(db,stop,older){
  if(older&&stop===5&&db.baby.birth)return [dayOf(S.addMonths(db.baby.birth,72)),'9999-12-31']
  return stageRange(db,stop)
}
module.exports={browseRange,labels,stage,current,dayOf,age,group,calendar,addDays,stageRange,histRange,planPhotoDelete}
