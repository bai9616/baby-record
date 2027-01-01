const a=require('node:assert/strict'),fs=require('fs')
global.wx={getStorageSync:()=>'',getFileSystemManager:()=>({}),env:{}}
let p
global.Page=def=>{p={...def,setData(x){Object.assign(this.data,x)}}}
const U='../miniprogram/utils/',L=require(U+'sharedLedger'),R=require(U+'recordDisplay'),S=require(U+'store')
require('../miniprogram/pages/timeline/timeline')
const day='2027-01-02',start=L.start(day),now=start+4*3600000
const list=[{type:'milk',id:'m',ts:start+1000,value:150},{type:'milk',id:'duplicate',value:160,ts:start+3000,review:true},{type:'water',id:'w',ts:start+5000,value:70},{type:'sleep',id:'s',ts:now-110*60000-41000}]
const summary=L.view(list,day,{member:'m'}),last=R.recent(list,now,L.time,L.describe)
a.equal(summary.pending.length,1);a.equal(summary.today.milk,150);a.equal(last.lastFeedMl,150);a.match(last.lastFeed,/150/)
for(const keep of [true,false])a.equal(L.summary(list.map(r=>r.review?{...r,review:false,deleted:!keep}:r),start,now).milk,keep?310:150)
p.data.sharedMode=true;p.data.house={write:true};p.data.selectedDay=day;p.careRows=list;p.ledger={serverTime:now,verified:Date.now()}
const open=type=>p.openDetail({currentTarget:{dataset:{type}}})
open('feed')
a.equal(p.data.detail.stats.ml,150)
open('sleep')
a.equal(p.data.detail.stats.sleepMin,110)
a.equal(p.data.detail.plot.segments.length,1)
a.ok(p.data.detail.rows[0].live)
a.equal(list[3].end,undefined)
a.equal(p.data.detail.stats.sleepMin,require(U+'liveSleep')(summary.today.sleep,list[3].ts,day,now,start))
for(const [n,t] of [[59,'59分钟'],[60,'1小时'],[61,'1小时1分'],[110,'1小时50分'],[120,'2小时'],[272,'4小时32分']]){
 a.equal(R.fmt(n).replace(/\s/g,''),t)
 a.equal(S.fmtDuration(n).replace(/\s/g,''),t)
}
console.log('PASS last milk, duplicate exclusion + both resolutions, water, live sleep, duration boundaries')
p.data.sharedMode=false
p.data.detail=null
const old={records:[{id:'test1',type:'feed',kind:'奶粉',ts:now,ml:150}],baby:{}}
let local=structuredClone(old),modal
S.load=()=>structuredClone(local);S.save=db=>{local=structuredClone(db)}
S.commitLatest=mutate=>{mutate(local);return local}
p.onShow=()=>{}
wx.showToast=()=>{}
wx.showModal=o=>{modal=o}
const remove=()=>p.del({currentTarget:{dataset:{id:'test1'}}})
remove();a.equal(modal.confirmText,'删除');modal.success({confirm:false});a.deepEqual(local,old)
remove();modal.success({confirm:true});a.equal(local.records.length,0);a.equal(p.data.undo.kind,'deleted')
p.undoLast();a.deepEqual(local,old)
console.log('PASS delete confirmation, cancel, confirm and restore')
require('../miniprogram/pages/journey/journey')
for(const [i,k] of ['camera','album','file'].entries()){
 let picked
 wx.showActionSheet=opts=>{a.deepEqual(opts.itemList,['📸 拍照','📷 从相册选','📁 从文件导入']);opts.success({tapIndex:i});opts.complete()}
 p.pick=v=>picked=v
 p.photoMenu()
 a.equal(picked,k);a.equal(p.data.jarPanel,'')
}
for(const name of ['journey','timeline','me']){
 const base='miniprogram/pages/'+name+'/'+name
 a.ok(JSON.parse(fs.readFileSync(base+'.json')).enablePullDownRefresh)
 const xml=fs.readFileSync(base+'.wxml','utf8')
 a.doesNotMatch(xml,/>\s*(更多|刷新|记住登录)\s*</)
}
console.log('PASS three photo routes and cleanup, three refresh flags')
