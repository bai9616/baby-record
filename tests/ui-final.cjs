global.wx={getFileSystemManager:()=>({}),env:{USER_DATA_PATH:'/fixture'}}
const assert=require('node:assert/strict')
const month=require('../miniprogram/utils/journeyMonth')
const {range,trend}=require('../miniprogram/utils/detailPeriod')
const {apply}=require('../miniprogram/utils/feedingPage')
const F=require('../miniprogram/utils/feeding')
const M=require('../miniprogram/utils/remind')
const date='2024-02-29',other='2024-02-27'
const item={entries:[],logs:[],milestones:[],pics:[{}],plans:[],tasks:[{}]}
const groups={[date]:item,[other]:item}
const grid=month('2024-02',[date],groups,'todo','')
assert.equal(grid.cells.filter(c=>c.num).length,29)
assert.deepEqual(grid.matches,[date])
assert.equal(grid.cells.find(c=>c.date===other).marked,false)
assert.deepEqual(month('2024-02',[date],groups,'record','').matches,[])
assert.deepEqual(month('2024-02',[date],groups,'photo',other).matches,[])
assert.equal(range(date,'month').toDate,date)
assert.equal(range('2025-01-01','week').fromDate,'2024-12-26')
assert.equal(range('2025-01-01','week').toDate,'2025-01-01')
assert.equal(range('2024-02-29','month').fromDate,'2024-02-01')
assert.equal(range('2024-03-01','month').fromDate,'2024-03-01')
assert.equal(range('2024-03-01','month').toDate,'2024-03-01')
const start=+new Date(date+'T00:00:00')
const bars=trend([{type:'diaper',kind:'混合',ts:start}], 'diaper',start,start+86400000)
assert.deepEqual([bars[0].a,bars[0].b],[1,1])
const db={baby:{},records:[],reminders:[{id:'t',title:'test',onceDate:date}],suggestionOff:{},reminderDone:{},vaccines:{},checkupsDone:{}}
for(const day of [other,date,'2024-03-01'])assert.equal(M.todayTodos(db,day).some(x=>x.id==='t'),day>=date)
for(const back of [0,5,10,20]){
 const copy=structuredClone(db)
 copy.reminders.push({id:'early',title:'today',time:'00:01',onceDate:'2024-03-01'})
 const first=M.todayTodos(copy,'2024-03-01')[0]
 assert.equal(first.id,'t')
 assert.equal(first.overdue,true),before=Date.now()
 apply(copy,'local',{action:'start',side:'L',back})
 const actual=F.view(copy,'local').timer.start+([5,10].includes(back)?back*60000:0)
 assert(actual>=before&&actual<=Date.now())
}
console.log('PASS calendar scope, leap dates, mixed diapers, one-day tasks, timer backfill')
let p
global.Page=page=>p=page
require('../miniprogram/pages/timeline/timeline')
const mode=require('../miniprogram/utils/accountMode')
mode.enabled=mode.familyOnly=true
p.setData=patch=>Object.assign(p.data,patch)
p.showRecords()
assert.equal(p.data.needsFamily,true)
let calls=[]
for(const k of ['Feed','Diaper']){
 p['choose'+k]=()=>calls.push(k)
 p['confirm'+k]=()=>calls.push('save')
}
const milk={currentTarget:{dataset:{ml:120}}},wet={currentTarget:{dataset:{kind:'尿'}}}
p.quickMilk(milk)
Object.assign(p.data,{needsFamily:false,isToday:true,sharedMode:true,house:{write:false}})
p.quickMilk(milk)
assert.equal(calls.length,0)
p.data.house.write=true
p.quickMilk(milk)
p.quickMilk(milk)
p.quickChange(wet)
assert.deepEqual(calls,['Feed','save','Diaper','save'])
p.data.isToday=false
p.quickMilk(milk)
assert.deepEqual(calls,['Feed','save','Diaper','save','Feed'])
console.log('PASS login gate, readonly, double tap, distinct actions and historical day')

{
 const copy=structuredClone(db)
 copy.reminderDone['2024-02-27|custom-t']=true
 assert.ok(M.todayTodos(copy,'2024-02-29').some(x=>x.id==='t'&&!x.done))
 copy.reminderDone['2024-03-01|custom-t']=true
 assert.ok(M.todayTodos(copy,'2024-03-01').find(x=>x.id==='t')?.done)
 assert.ok(!M.todayTodos(copy,'2024-03-02').some(x=>x.id==='t'))
 copy.reminders[0].snoozeUntil='2024-03-04'
 assert.ok(!M.todayTodos(copy,'2024-03-02').some(x=>x.id==='t'))
 assert.ok(M.todayTodos(copy,'2024-03-04').some(x=>x.id==='t'&&!x.done))
 copy.immunization={plans:[{id:'due',displayName:'复测',manualDate:'2024-01-01'}]}
 assert.ok(M.todayTodos(copy,'2024-03-04').some(x=>x.vaccine&&x.overdue&&x.date==='2024-01-01'))
 copy.immunization.links=[{planId:'due',state:'active'}]
 assert.ok(!M.todayTodos(copy,'2024-03-04').some(x=>x.vaccine))
}
