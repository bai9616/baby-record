const a=require('node:assert/strict'),fs=require('node:fs')
const read=f=>fs.readFileSync('miniprogram/'+f,'utf8')

let p,stops=0,copied,toast,callback
const now=Date.parse('2027-01-02T12:00:00+08:00'),day='2027-01-02'
const memory=new Map()
global.wx={env:{USER_DATA_PATH:'fixture'},getStorageSync:k=>memory.get(k),setStorageSync:(k,v)=>memory.set(k,v),removeStorageSync:k=>memory.delete(k),getFileSystemManager:()=>({}),stopPullDownRefresh(){stops++},showToast:r=>{toast=r.title},setClipboardData:r=>{copied=r.data;callback=r}}
const store=require('../miniprogram/utils/store'),album=require('../miniprogram/pages/journey/album')
global.Page=def=>{p={...def,data:structuredClone(def.data),setData(values){for(const [k,v] of Object.entries(values)){if(k.includes('.')){const parts=k.split('.');let obj=this.data;for(const n of parts.slice(0,-1))obj=obj[n];obj[parts.at(-1)]=v}else this.data[k]=v}}}}
const event=dataset=>({currentTarget:{dataset}})
const load=p=>require('../miniprogram/pages/'+p+'/'+p)
async function run(){
  store.todayStr=()=>day
  const rows=[{id:'old',type:'growth',ts:now-86400000,height:61,weight:5.4},{id:'future',type:'growth',ts:now+86400000,height:70,weight:9},{id:'deleted',type:'growth',ts:now+3000,height:99,weight:99,deleted:true},{id:'current',type:'growth',ts:now,height:62.5,weight:5.8},{id:'diary',type:'note',text:'synthetic diary',ts:now-86400000},{id:'mile',type:'note',milestone:true,text:'synthetic milestone',ts:now}]
  store.load=()=>({records:structuredClone(rows),baby:{birth:'2026-10-01'}})
  load('journey');const journey=p
  journey.toggleJar(event({panel:'growth'}));a.equal(journey.data.lastGrowth,'62.5 cm · 5.8 kg');a.equal(journey.data.lastMilestone,'synthetic milestone');a.equal(journey.data.lastDiary,'01-01')
  journey.openGrowth({...event({kind:'growth'}),day});a.equal(journey.data.growthSheet.height,'62.5');a.equal(journey.data.growthSheet.weight,'5.8');journey.openGrowth({...event({kind:'growth'}),day:'2027-01-01'});a.equal(journey.data.growthSheet.height,'61')
  a.deepEqual(rows[3],{id:'current',type:'growth',ts:now,height:62.5,weight:5.8})
  journey.data.album=true;journey.data.albumWrite=true;album.database=()=>({records:[{id:'scoped',type:'growth',ts:now,height:55,weight:4}]});journey.openGrowth({...event({kind:'growth'}),day});a.equal(journey.data.growthSheet.height,'55');a.equal(journey.data.growthSheet.weight,'4');journey.data.albumWrite=false;journey.data.growthSheet=null;journey.openGrowth({...event({kind:'growth'}),day});a.equal(journey.data.growthSheet,null)
  console.log('PASS growth last values, historical day, excluded future/deleted, diary date, scoped family, readonly')
  journey.albumState=null; journey.onShow=async()=>{throw Error('mock unavailable')};await a.rejects(journey.onPullDownRefresh(),/mock unavailable/);a.equal(stops,1)
  load('timeline');const timeline=p;timeline.ledger=null;timeline.onShow=async()=>{};await timeline.onPullDownRefresh();a.equal(stops,2)
  timeline.ledger={};timeline.sharedRefresh=async()=>{throw Error('mock offline')};await a.rejects(timeline.onPullDownRefresh(),/mock offline/);a.equal(stops,3)
  load('me');const mine=p;mine.onShow=async()=>{};await mine.onPullDownRefresh();a.equal(stops,4)
  mine.onShow=async()=>{throw Error('mock offline')};await a.rejects(mine.onPullDownRefresh(),/mock offline/);a.equal(stops,5)
  const account=require('../miniprogram/pages/me/accountPage');await account.onPullDownRefresh.call({session:'fixture',run:async()=>{}});a.equal(stops,6)
  console.log('PASS all 3 pull-down lifecycle call/stop + error; local and account my-page')
  timeline.data.detail={title:'喂奶详情',fromDate:'2027-01-01',fromTime:'00:00',toDate:day,toTime:'23:59',rows:[{dayText:'01-01',timeText:'12:00',title:'奶粉 150 ml'},{dayText:'01-02',timeText:'12:00',title:'奶粉 120 ml'}]};timeline.resumeTicket={}
  timeline.copyRows();a.match(copied,/2027-01-01 00:00 — 2027-01-02 23:59/);a.match(copied,/150 ml/);a.match(copied,/120 ml/);callback.success();a.match(timeline.data.copyHint,/共2条/);clearTimeout(timeline.copyTimer);timeline.data.copyHint='';timeline.copyRows();timeline.resumeTicket={};callback.success();a.equal(timeline.data.copyHint,'');timeline.copyRows();callback.fail();a.equal(toast,'复制失败，请重试');timeline.data.detail.error='bad';copied='';timeline.copyRows();a.equal(copied,'');timeline.data.detail.line=false;timeline.flipChart();a.equal(timeline.data.detail.line,true)
  console.log('PASS clipboard exact date range, count, stale callback isolation, failure, chart toggle (mock API)')
  const header=require('../miniprogram/utils/familyHeadline');a.equal(header.format({baby:{birth:'2026-10-01'}},'虚构长名称',day),'虚构长名称 · 3个月1天');const long='虚构超长名称宝宝家庭档案测试名称';a.equal(header.format({baby:{birth:'2026-10-01'}},long,day),'虚构超长名称宝宝… · 3个月1天')
  const j=read('pages/journey/journey.js'),jx=read('pages/journey/journey.wxml'),tx=read('pages/timeline/timeline.wxml');a.match(j,/\['🌸','🍑','🎉','👣','🛴','📚'\]/u);for(const [cue,icon] of [['照片','📷'],['待办','📋'],['成长','🌿'],['疫苗','💉'],['日历','📅'],['产检','🩺']]){a.match(jx,new RegExp('aria-label="'+cue+'"[^>]*>'+icon,'u'))}a.equal((tx.match(/bindtap="openLate"/g)||[]).length,1)
  for(const f of ['pages/me/account.wxml','pages/journey/journey.wxml','pages/timeline/timeline.wxml','pages/history/history.wxml','pages/history/history.js'])a.doesNotMatch(read(f),/陶陶·(?:时光|记录|我的)|夜奶|个人记录|和陶陶妈一起记|复制给AI分析|继续使用原家庭空间|更多记录|记住登录/)
  const tabs=JSON.parse(read('app.json')).tabBar.list;a.deepEqual(tabs.map(t=>t.text),['时光','记录','我的']);for(const t of tabs)for(const k of ['iconPath','selectedIconPath']){const icon=fs.readFileSync('miniprogram/'+t[k]);a.equal(icon.readUInt32BE(16),81);a.equal(icon.readUInt32BE(20),81)}
  console.log('PASS header calculations, fixed source icons, listed forbidden phrases, three 81x81 tab assets')
}
run().catch(e=>{console.error(e);process.exitCode=1})
