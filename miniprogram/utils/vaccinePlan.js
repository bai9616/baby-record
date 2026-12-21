const S = require('./store')
const paid = [
  ['five','五联'],['four','四联'],['hib','Hib'],['pcv','肺炎球菌结合'],
  ['rota','轮状病毒'],['var','水痘'],['flu','流感'],['ev71','手足口（EV71）'],
  ['men','流脑结合'],['ipv','单独 IPV（自选）'],['hav','甲肝灭活（自选）']
].map(([key,name]) => ['opt_'+key,null,name,'按接种门诊安排填写日期'])
const catalog = S.VACCINES.concat(paid)
function due(birth, months) {
  if (!birth || months == null) return ''
  const [y,m,d] = birth.split('-').map(Number)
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
module.exports = {catalog,due,rows,events}
