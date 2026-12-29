const assert=require('node:assert/strict')
const data=new Map()
let fail=false,nav='',vaccinePage
global.wx={getFileSystemManager:()=>({}),env:{USER_DATA_PATH:'/test'},
 getStorageInfoSync:()=>({keys:[...data.keys()]}),
 getStorageSync:k=>structuredClone(data.get(k)),
 setStorageSync:(k,v)=>{if(fail)throw Error('空间不足');data.set(k,structuredClone(v))},
 navigateTo:({url})=>{nav=url}}
global.Page=x=>{vaccinePage=x;x.data=x.data||{};x.setData=d=>Object.assign(x.data,d)}
const S=require('../miniprogram/utils/store')
const T=require('../miniprogram/utils/stageTools')
const B=require('../miniprogram/utils/backup')
const F=require('../miniprogram/utils/feeding')
const sync=require('../miniprogram/utils/familySync')
const scope=require('../miniprogram/utils/localScope')
const page={...require('../miniprogram/utils/stagePage'),data:{},setData(d){Object.assign(this.data,d)}}
const db=S.load(),ts=Date.parse('2026-01-01T23:55:00+08:00')
const event={action:'savePump',id:'pump1',ts,leftMl:50,rightMl:70,minutes:12}
const send=detail=>page.onStage({detail})
db.baby.birth='2025-10-01'
db.stage='born'
db.records=[F.record('a',ts-120000,[{method:'direct',leftMs:480000,rightMs:360000},{method:'formula',ml:60}]),F.record('b',ts-60000,[{method:'bottle',ml:90}])]
db.vaccinePlan={ids:['test'],mode:'mixed',region:['陕西省','西安市']}
db.vaccines={test:{date:'2025-11-11'}}
db.future={keep:true}
S.save(db)
let notices=0
sync.notify=()=>notices++
const old=structuredClone(db)
const {plan}=require('../miniprogram/pages/family/past')
const day='2026-01-01'
page.loadStageTools(day)
assert.equal(page.data.stageTools.vaccine.region,'陕西省 · 西安市')
send({action:'vaccine'})
assert.equal(nav,'/pages/vaccine/vaccine')
fail=true
send(event)
assert(page.data.stageError)
assert(!S.load().privateStageV1)
fail=false
send(event)
send(event)
assert.equal(page.data.stageSaved,event.id)
assert.equal(page.data.stageTools.pump.totalMl,120)
assert.equal(page.data.stageTools.pump.minutes,12)
assert.equal(page.data.stageTools.pump.count,1)
send({...event,leftMl:10})
assert(page.data.stageError)
for(const bad of [{ts:Date.now()+60000},{minutes:-1},{leftMl:0,rightMl:0},{rightMl:Infinity}]){
 send({...event,id:'invalid',...bad})
 assert(page.data.stageError)
}
const entries=[{id:'vaccine',enabled:false},{id:'pump',enabled:true}]
send({action:'entries',entries})
assert.deepEqual(T.view(S.load(),day).entries.map(({id,enabled})=>({id,enabled})),entries)
send({action:'entries',entries:[entries[0],entries[0]]})
assert(page.data.stageError)
assert.equal(notices,0)
const transition={stage:'preg'}
T.change(transition,{action:'entries',entries})
transition.stage='born'
assert.deepEqual(T.view(transition,day).entries.map(({id,enabled})=>({id,enabled})),entries)
const fresh=S.load()
assert.equal(T.view(fresh,'2026-01-02').pump.count,0)
assert.deepEqual(F.summary(fresh.records),{count:2,ml:150,minutes:14,leftMs:480000,rightMs:360000})
assert.deepEqual(sync.project(fresh,0,Date.now()),sync.project(old,0,Date.now()))
assert.deepEqual(plan(fresh,true),plan(old,true))
const {privateStageV1,...other}=fresh
assert.deepEqual(other,old)
assert.throws(()=>B.validateBackup({...fresh,privateStageV1:{}}))
assert.throws(()=>T.validate({...fresh,privateStageV1:{...privateStageV1,pumps:[event,event]}}))
scope.identity('a'.repeat(32))
send({...event,id:'wrong'})
assert(page.data.stageError)
scope.identity('')
assert.equal(S.load().privateStageV1.pumps.length,1)
const v3={selection:{mode:'free',region:{province:'610000',raw:['陕西省','西安市']}},plans:[{displayName:'示例'}],events:[]}
fresh.immunization=v3
S.save(fresh)
require('../miniprogram/pages/vaccine/vaccine')
vaccinePage.onShow()
assert.equal(vaccinePage.data.inherited.region,'陕西省 · 西安市')
assert.deepEqual(S.load().immunization,v3)
assert.deepEqual(S.load().vaccines,old.vaccines)
const inherited=S.load()
inherited.immunization={selection:{mode:'unset'},plans:[],events:[]}
S.save(inherited)
vaccinePage.refresh()
assert.equal(vaccinePage.data.inherited.configured,false)
assert.equal(vaccinePage.data.inherited.readOnly,true)
inherited.immunization={...v3,plans:[
  {id:'a',state:'confirmed',appointmentDate:'2027-01-01'},
  {id:'b',state:'confirmed',manualDate:'2027-01-02',appointmentDate:'2027-01-03'},
  {id:'c',state:'confirmed',manualDate:'2027-01-05'},
  {id:'d',state:'cancelled'}],links:[{state:'active',planId:'c',eventId:'x'}],
  events:[{id:'x',status:'active',actualDate:'2027-01-04'}]}
S.save(inherited)
vaccinePage.refresh()
assert.deepEqual(vaccinePage.data.inherited.plans.map(p=>p.date),['2027-01-01','2027-01-03'])
assert.equal(vaccinePage.data.inherited.events[0].date,'2027-01-04')
assert.deepEqual(S.load().immunization,inherited.immunization)
B.buildFullBackup(fresh,async()=>null).then(({payload})=>{
 assert.deepEqual(B.validateBackup(payload).db.privateStageV1,privateStageV1)
 console.log('R-052 P1 private pump, isolation, stage entries, vaccine inheritance, backup OK')
}).catch(e=>{console.error(e);process.exitCode=1})