const S = require('./store')
const paid = [
  ['five','五联'],['four','四联'],['hib','Hib'],['pcv','肺炎球菌结合'],
  ['pcv13','13价肺炎球菌结合'],['ppv23','23价肺炎球菌多糖'],
  ['rota1','单价口服轮状'],['rota5','五价口服轮状'],['rota6','六价口服轮状'],
  ['rota','轮状病毒'],['var','水痘'],['flu','流感'],['ev71','手足口（EV71）'],
  ['men','流脑结合'],['ipv','单独 IPV（自选）'],['hav','甲肝灭活（自选）']
].map(([key,name]) => ['opt_'+key,null,name,'按接种门诊安排填写日期'])
const catalog = S.VACCINES.concat(paid)
function due(birth, months) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(birth) || months == null) return ''
  const [y,m,d] = birth.split('-').map(Number)
  const birthDate=new Date(y,m-1,d)
  if(birthDate.getMonth()!==m-1||birthDate.getDate()!==d)return ''
  const t = new Date(y,m-1+months,1)
  t.setDate(Math.min(d,new Date(y,m+months,0).getDate()))
  return t.getFullYear()+'-'+S.pad(t.getMonth()+1)+'-'+S.pad(t.getDate())
}
function rows(db) {
  const raw = db.vaccinePlan && typeof db.vaccinePlan === 'object' ? db.vaccinePlan : null
  const plan = raw ? {ids:Array.isArray(raw.ids)?raw.ids:Object.keys(raw).filter(k=>k!=='ids'&&k!=='dates'),
    dates:raw.dates&&typeof raw.dates==='object'&&!Array.isArray(raw.dates)?raw.dates:raw} : null
  const vaccines = db.vaccines && typeof db.vaccines === 'object' ? db.vaccines : {}
  return catalog.filter(([id,m]) => vaccines[id] || (plan ? plan.ids.includes(id) : m != null))
    .map(([id,m,name,note]) => {
      const rec = vaccines[id]
      const date = rec?.date || plan?.dates[id] || due(db.baby && db.baby.birth,m)
      return {id,name,note,date,paid:m==null,done:!!rec?.date,kind:'vaccine'}
    })
}
function events(db) {
  return rows(db).concat((db.customVaccines||[]).map(c => ({
    id:c.id, name:c.name, date:c.date || c.plan, done:!!c.date, kind:'custom'
  }))).filter(e=>e.date).sort((a,b)=>a.date.localeCompare(b.date))
}
// Read-only projection. Never synthesize the default plan for a V3 archive.
function calendarEvents(db){
  const ledger=db.immunization
  if(!ledger)return events(db).filter(e=>e.done||db.vaccinePlan||e.kind==='custom')
  const list=xs=>Array.isArray(xs)?xs.filter(Boolean):[]
  const linked=new Set(list(ledger.links).filter(x=>x.state==='active').map(x=>x.planId))
  const dated=(x,date,done)=>({id:x.id,name:x.displayName||'未命名记录',date,done})
  return [
    ...list(ledger.plans).filter(x=>x.state!=='cancelled'&&!linked.has(x.id)).map(x=>dated(x,x.appointmentDate||x.manualDate,false)),
    ...list(ledger.events).filter(x=>x.status==='active').map(x=>dated(x,x.actualDate,true))
  ].filter(x=>require('./photoTimeline').isDate(x.date)).sort((a,b)=>a.date.localeCompare(b.date))
}
module.exports = {catalog,due,rows,events,calendarEvents}
