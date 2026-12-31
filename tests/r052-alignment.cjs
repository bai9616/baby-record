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
