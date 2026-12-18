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
    for(const c of db.customVaccines){
      if(c.date)get(c.date).logs.push('已接种 · '+c.name)
      else if(c.plan)get(c.plan).plans.push(c.name)
    }
    for(const [id,,name] of S.VACCINES)if(db.vaccines[id]?.date)get(db.vaccines[id].date).logs.push('已接种 · '+name)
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
module.exports={labels,stage,current,dayOf,age,group,calendar}
