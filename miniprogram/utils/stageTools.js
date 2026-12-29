const labels={pump:'吸奶',vaccine:'疫苗'}
const check=ok=>{if(!ok)throw Error('请核对吸奶记录或入口设置，原数据未更改')}
const plain=v=>v && typeof v==='object' && !Array.isArray(v)
const dayOf=ts=>new Date(ts+28800000).toISOString().slice(0,10)
function normalizeEntries(list){
  check(Array.isArray(list)&&list.length===2&&new Set(list.map(i=>i?.id)).size===2)
  return list.map(i=>{
    check(plain(i)&&Object.prototype.hasOwnProperty.call(labels,i.id)&&typeof i.enabled==='boolean')
    return {id:i.id,enabled:i.enabled}
  })
}
function row(input){
  const {id,ts,leftMl,rightMl,minutes}=input
  check(typeof id==='string' && id.trim() && id.length<=128)
  check(Number.isSafeInteger(ts)&&ts>0&&ts<8640000000000000-28800000)
  check([leftMl,rightMl,minutes].every(n=>Number.isSafeInteger(n)&&n>=0))
  check(Number.isSafeInteger(leftMl+rightMl)&&leftMl+rightMl>0)
  return {id,ts,leftMl,rightMl,minutes}
}
function validate(db){
  const data=db.privateStageV1
  if(data===undefined)return
  check(plain(data)&&Array.isArray(data.pumps)&&plain(data.stages))
  const ids=new Set()
  for(const r of data.pumps){
    check(plain(r)&&!ids.has(row(r).id))
    ids.add(r.id)
  }
  for(const list of Object.values(data.stages))normalizeEntries(list)
  if(data.lastEntries!==undefined)normalizeEntries(data.lastEntries)
}
function vaccine(db){
  const plan=db.vaccinePlan,selection=db.immunization?.selection
  const region=selection?.region||plan?.region
  const parts=Array.isArray(region?.raw)&&region.raw.length?region.raw:Array.isArray(region)?region:plain(region)?[region.province,region.city,region.district]:[region]
  const mode=selection?.mode||plan?.mode||(plan?'custom':'unset')
  return {configured:mode!=='unset'||!!db.immunization?.plans?.length,region:parts.filter(x=>typeof x==='string'&&x).join(' · '),mode}
}
function view(db,day){
  validate(db)
  const state=db.privateStageV1
  const stage=db.stage||'born'
  const defaults=Object.keys(labels).map(id=>({id,enabled:stage==='born'}))
  const list=state?.stages[stage]||state?.lastEntries||defaults
  const entries=list.map(({id,enabled})=>({id,label:labels[id],enabled}))
  const rows=(state?.pumps||[]).filter(r=>dayOf(r.ts)===day).map(r=>({...row(r),timeText:new Date(r.ts+28800000).toISOString().slice(11,16),totalMl:r.leftMl+r.rightMl})).sort((a,b)=>b.ts-a.ts)
  const pump={rows,count:rows.length,leftMl:0,rightMl:0,totalMl:0,minutes:0}
  for(const r of rows)for(const k of ['leftMl','rightMl','totalMl','minutes'])pump[k]+=r[k]
  return {day,entries,pump,vaccine:vaccine(db)}
}
function change(db,e){
  validate(db)
  const data=db.privateStageV1||{pumps:[],stages:{}}
  if(e.action==='savePump'){
    const item=row(e)
    if(item.ts>Date.now())throw Error('吸奶时间不能晚于现在')
    const previous=data.pumps.find(x=>x.id===item.id)
    if(previous){
      if(JSON.stringify(row(previous))!==JSON.stringify(item))throw Error('这条吸奶记录已保存，请重新核对')
      return false
    }
    data.pumps.push(item)
  }else if(e.action==='entries'){
    const stage=db.stage||'born'
    data.lastEntries=normalizeEntries(e.entries)
    data.stages={...data.stages,[stage]:data.lastEntries.map(item=>({...item}))}
  }else throw Error('无法识别此操作')
  db.privateStageV1=data
  return true
}
module.exports={validate,change,view,vaccine,dayOf}