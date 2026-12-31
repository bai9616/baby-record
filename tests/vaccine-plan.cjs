global.wx={getFileSystemManager:()=>({})}
const assert=require('node:assert/strict')
const S=require('../miniprogram/utils/store')
const V=require('../miniprogram/utils/vaccinePlan')
const R=require('../miniprogram/utils/route')
const M=require('../miniprogram/utils/remind')
let db={baby:{birth:'2024-01-31'},vaccines:{bcg:{date:'2024-02-01',place:'旧记录'}},
  customVaccines:[{id:'old',name:'原预约',plan:'2026-12-20'}]}
S.todayStr=()=> '2026-12-19'
let page
global.Page=p=>page=p
global.getApp=()=>({})
global.wx={getStorageSync:()=>structuredClone(db),setStorageSync:(_,v)=>db=structuredClone(v),
  showModal:o=>o.success({confirm:true}),showToast(){}}
require('../miniprogram/pages/vaccine/vaccine')
page.setData=function(patch){
  for(const [key,value] of Object.entries(patch)){
    const match=/^options\[(\d+)\]\.(\w+)$/.exec(key)
    if(match)this.data.options[match[1]][match[2]]=value
    else this.data[key]=value
  }
}
const tap=(dataset,value)=>({currentTarget:{dataset},detail:{value}})
page.onShow()
assert(page.data.choosing)
assert.equal(V.due('2024-01-31',1),'2024-02-29')
assert.equal(V.due('2025-01-31',1),'2025-02-28')
page.selectFree(tap({mode:'none'}))
for(const id of ['hepb2','opt_five','opt_pcv']){
  const i=page.data.options.findIndex(o=>o.id===id)
  page.toggleOption(tap({i}))
  if(id!=='opt_pcv')page.pickPlan(tap({i},'2026-12-20'))
}
page.savePlan()
assert.equal(db.vaccines.bcg.place,'旧记录')
assert.equal(db.customVaccines.length,1)
assert.equal(page.data.entries.length,3)
assert(page.data.cells.find(c=>c.n===20).plan)
assert.equal(R.group(db,false)['2026-12-20'].plans.length,3)
assert.deepEqual(R.group(db,true),{})
const alerts=day=>M.todayTodos(db,day).filter(t=>t.vaccine)
assert.equal(alerts('2026-12-12').length,0)
assert.equal(alerts('2026-12-13').length,3)
assert.equal(alerts('2026-12-28').length,3)
assert.ok(alerts('2026-12-28').every(t=>t.overdue))
page.tapVaccine(tap({id:'opt_five'}))
page.onInput(tap({k:'plan'},'2026-12-19'))
page.saveEdit()
assert(!db.vaccines.opt_five)
page.tapVaccine(tap({id:'opt_five'}))
page.onInput(tap({k:'date'},'2026-12-20'))
page.saveEdit()
assert(!db.vaccines.opt_five)
page.onInput(tap({k:'date'},'2026-12-19'))
page.saveEdit()
assert(page.data.cells.find(c=>c.n===19).log)
assert.equal(alerts('2026-12-19').length,2)
page.tapVaccine(tap({id:'opt_five'}))
page.unmark()
assert.equal(alerts('2026-12-19').length,3)
page.onShow()
assert(!page.data.choosing)
page.changeMonth(tap({step:1}))
assert.equal(page.data.ym,'2027-01')
console.log('PASS vaccine plan, calendar, reminders, privacy and legacy records')

assert.equal(V.due('2025-01',2),'')
assert.equal(V.due('2025-02-29',2),'')
page.choose()
page.selectMode(tap({mode:'mixed'}))
assert(page.data.months.some(g=>g.items.some(o=>o.id==='opt_pcv13')))
page.selectMode(tap({mode:'free'}))
assert(page.data.options.every(o=>o.locked||o.checked===!o.paid))
page.selectMode(tap({mode:'custom'}))
assert(page.data.options.every(o=>o.checked===o.locked))
assert(page.data.options.find(o=>o.id==='bcg').checked)
page.regionChanged(tap({},['陕西省','西安市','雁塔区']))
page.savePlan()
assert.equal(db.vaccinePlan.region[1],'西安市')
assert.equal(db.vaccines.bcg.place,'旧记录')
