const assert=require('node:assert/strict')
const fs=require('node:fs')
global.wx={env:{USER_DATA_PATH:'mock'},getFileSystemManager:()=>({}),getStorageSync:()=>'',pageScrollTo(){}}
const R=require('../miniprogram/utils/route'),T=require('../miniprogram/utils/photoTimeline')
const V=require('../miniprogram/utils/vaccinePlan'),month=require('../miniprogram/utils/journeyMonth')
const sleep=require('../miniprogram/utils/liveSleep')
const birth='2024-02-29',db={baby:{birth}}
for(const [d,s] of [['2023-05-24',0],['2023-05-25',1],[birth,2],['2025-02-27',3],['2025-02-28',4],['2027-02-27',4],['2027-02-28',5],['2030-02-28',null]]){
 assert.equal(T.stageOf(d,birth),s,d)
 for(let i=0;i<6;i++){
   const [a,b]=R.stageRange(db,i)
   assert.equal(a<=d&&d<=b,i===s||i===3&&d===birth,d+' stage '+i)
 }
}
const date='2026-12-29',midnight=Date.parse(date+'T00:00:00'),now=midnight+(23*60+34)*60000
for(let i=0;i<2;i++)assert.equal(sleep(447,midnight+(19*60+56)*60000,date,now),665)
assert.equal(sleep(10,midnight-60000,date,midnight+120000),12)
assert.equal(sleep(10,now+1000,date,now),10)
assert.equal(sleep(10,null,date,now),10)
const ledger={immunization:{plans:[{id:'a',appointmentDate:date},{id:'b',manualDate:date},{id:'c',state:'cancelled',manualDate:date}],links:[{state:'active',planId:'b'}],events:[{id:'evt',actualDate:date,status:'active'}]}}
const copy=structuredClone(ledger)
assert.deepEqual(V.calendarEvents(ledger).map(x=>x.id),['a','evt'])
assert.deepEqual(ledger,copy)
const groups={[date]:{tasks:[{title:'后',time:'14:00'},{title:'先',time:'08:00'}],plans:['计划'],watch:[{name:'示例'}],logs:['记录'],entries:[],milestones:[],pics:[{}]}}
for(const key of ['todo','plan','watch','record','photo']){
 const g=month('2026-12',[date],groups,key,date)
 const cell=g.cells.find(x=>x.date===date)
 assert.deepEqual(g.matches,[date])
 assert.deepEqual(['todo','plan','watch','record','photo'].filter(k=>cell[k]),[key])
 assert.ok(cell.selected)
 assert.ok(month.agenda(g.matches,groups,key).every(x=>x.kind===key))
}
const list=month.agenda([date],groups,'')
assert.deepEqual(list.map(x=>x.kind),['todo','plan','watch'])
assert.match(list[0].rows[0].text,/先/)
let p
global.Page=x=>{p={...x,data:structuredClone(x.data),setData(d,cb){Object.assign(p.data,d);cb?.()},draw(){}}}
require('../miniprogram/pages/journey/journey')
const touch=w=>({touches:[{clientX:0,clientY:0},{clientX:w,clientY:0}]})
p.setData({foldAll:false,openDays:{a:false}})
for(const [width,type,fold] of [[95,'touchend',false],[65,'touchcancel',false],[65,'touchend',true],[130,'touchend',false]]){
 p.pinchStart(touch(100));p.pinchMove(touch(width))
 assert.ok(p.data.compression>0||p.data.expansion>0)
 p.pinchEnd({type,touches:[]})
 assert.equal(p.data.foldAll,fold)
 assert.equal(p.data.compression,0)
}
p.ignoreTapUntil=0
p.toggleDay({currentTarget:{dataset:{date}}})
assert.equal(p.data.openDays[date],false)
p.setData({calendar:false,selectedDay:date,legend:'photo',calendarDate:'2026-12-28'})
p.toggleCalendar();assert.equal(p.data.selectedDay,'')
p.toggleCalendar();assert.equal(p.data.selectedDay,date)
assert.equal(p.data.legend,'photo')
const event={currentTarget:{dataset:{value:'photo'}}}
p.filterMonth(event);assert.equal(p.data.legend,'')
const read=f=>fs.readFileSync('miniprogram/'+f,'utf8')
const xml=read('pages/timeline/timeline.wxml')
assert.equal(xml.match(/bindtap="openLate"/g).length,1)
assert.ok(xml.indexOf('detail.trend.length')>xml.indexOf('detail.period')&&xml.indexOf('detail.trend.length')<xml.indexOf('detail.visibleRows'))
assert.doesNotMatch(read('pages/me/account.wxml'),/继续使用原家庭空间|个人记录|位家人一起记/)
assert.deepEqual(JSON.parse(read('app.json')).tabBar.list.map(x=>x.text),['时光','记录','我的'])
console.log('PASS Muse boundaries, sleep, V3 read-only projection, five calendar filters, pinch and tab return')

assert.deepEqual(R.browseRange(db,5,true),['2030-02-28','9999-12-31'])
assert.equal(R.browseRange(db,5,false)[1],'2030-02-27')
let component
global.Component=x=>{component=x}
require('../miniprogram/components/feeding/index')
const calls=[]
const form={properties:{feeding:{mode:'formula'}},newForm:x=>calls.push(x)}
for(const mode of ['formula','mixed','breast']){
 form.properties.feeding.mode=mode
 calls.length=0
 for(const method of ['bottle','direct','formula'])component.methods.openEntry.call(form,{currentTarget:{dataset:{method}}})
 assert.deepEqual(calls,mode==='formula'?['formula']:['bottle','direct','formula'])
}
form.properties.readonly=true
calls.length=0
component.methods.openEntry.call(form,{currentTarget:{dataset:{method:'bottle'}}})
assert.equal(calls.length,0)
require('../miniprogram/components/stage-tools/index')
component.methods.openPump.call({properties:{formula:true}})
const account=require('../miniprogram/pages/me/accountPage')
const me={data:{profile:{nickname:'测试'},details:false},setData(d){Object.assign(this.data,d)}}
account.toggleDetails.call(me);assert.equal(me.data.details,true)
account.closeAccount.call(me);assert.equal(me.data.details,false)
const S=require('../miniprogram/utils/store')
const oldLoad=S.load, oldSave=S.save
let saved
S.load=()=>({baby:{birth:'2024-01-01'},vaccines:{a:{date:'2024-03-04',oldField:42}},vaccinePlan:{ids:['a','b'],dates:{}},records:[]})
S.save=d=>{saved=d}
wx.showToast=()=>{}
require('../miniprogram/pages/vaccine/vaccine')
p.refresh=()=>{}
p.data.editing={kind:'vaccine',id:'b',plan:'2024-05-01'}
p.saveEdit()
assert.equal(saved.vaccinePlan.dates.b,'2024-05-01')
p.editSaving=false
p.data.editing={kind:'vaccine',id:'a',date:'2024-03-05',marked:true}
p.saveEdit()
assert.equal(saved.vaccines.a.oldField,42)
assert.equal(saved.vaccines.a.date,'2024-03-05')
const confirmed=require('../miniprogram/utils/watch').confirmedCard
assert.deepEqual(confirmed({done:true,date:saved.vaccines.a.date,name:'样例'}).dates,['2024-03-05'])
assert.equal(confirmed({done:false,date:saved.vaccinePlan.dates.b}),null)
assert.equal(confirmed({done:true,date:'2026-02-29'}),null)
p.onLoad({day:'2024-03-05'})
assert.equal(p.data.selected,'2024-03-05')
S.load=oldLoad;S.save=oldSave
console.log('PASS 6+ history, formula visibility, read-only, account sheet and rescheduling')

const tabs=xml.slice(xml.indexOf('class="backfillTabs"'),xml.indexOf('<block wx:if="{{late.tab'))
assert.equal((tabs.match(/bindtap="backfillGrowth"/g)||[]).length,2)
assert.equal((xml.match(/bindtap="backfillGrowth"/g)||[]).length,2)
const handoff=require('../miniprogram/utils/growthHandoff')
wx.switchTab=()=>{}
handoff.open('diary',date,'scope')
assert.equal(handoff.take('other'),undefined)
handoff.open('growth',date,'scope')
assert.equal(handoff.take('scope').day,date)
assert.equal(handoff.take('scope'),undefined)
assert.equal(month('2026-12',[],{},'','').cells[1].num,1)

{
  const order=require('../miniprogram/utils/journeyMonth').displayOrder
  const assertOrder=require('node:assert/strict')
  assertOrder(order('00:00',true)<order('23:59  护理'))
  assertOrder(order('19:55  护理')<order('18:00'))
  assertOrder(order('18:00')<order('09:05  护理'))
  assertOrder(order('00:00')<order(''))
}
