const assert=require('node:assert/strict')
const fs=require('node:fs')
const {handle}=require('../cloudfunctions/tinyFamily/core')
const db=new Map(),storage=new Map()
const tx={get:async k=>structuredClone(db.get(k)??null),set:async(k,v)=>db.set(k,structuredClone(v)),remove:async k=>db.delete(k)}
let p
global.Page=x=>{p=x;p.setData=(v,cb)=>{Object.assign(p.data,v);cb?.()}}
global.wx={pageScrollTo(){},hideLoading(){},getFileSystemManager:()=>({}),cloud:{init(){},callFunction:async({data})=>({result:await handle(tx,'fixture',data)})},
  getStorageInfoSync:()=>({keys:[...storage.keys()]}),getStorageSync:k=>storage.get(k),
  setStorageSync:(k,v)=>storage.set(k,v),showModal:o=>o.success({confirm:true})}
const root=process.env.TJ_UNIFIED_ROOT||'../miniprogram'
if(!process.env.TJ_UNIFIED_ROOT)Object.assign(require(root+'/utils/accountMode'),{enabled:true,env:'fixture'})
const a=require(root+'/utils/session')
const wait=()=>new Promise(r=>setImmediate(r))
const event=dataset=>({currentTarget:{dataset}})
async function test(){
 const r=await a.call('register','',{confirm:true})
 a.set(r.session,r.profile.number)
 await a.request('create',{name:'A',confirm:true,startSharing:true,baby:'Sample',guardian:true})
 a.select(true)
 const L=require(root+'/utils/sharedLedger')
 const now=Date.now(),day=L.day(now)
 const midnight=L.start(day)
 const project=require(root+'/pages/timeline/history')
 const rows=project({sleepingStart:now,records:[
   {type:'feed',ts:now,ml:30},{type:'feed',ts:now,ml:30},
   {type:'sleep',ts:midnight-600000,startTs:midnight-600000,endTs:midnight+300000}
 ]},[])
 const v=L.view(rows,day,{})
 assert.equal(v.today.milk,60)
 assert.equal(v.today.sleep,5)
 assert.equal(v.week.sleep,15)
 assert.equal(v.timer.ts,now)
 const legacy=project({records:[{type:'sleep',ts:midnight-60000,minutes:40}]},[])
 assert.equal(L.view(legacy,day,{}).today.sleep,0)
 assert.equal(L.view(legacy,L.day(midnight-1),{}).today.sleep,40)
 const old={baby:{name:'Sample',birth:day},stage:'born',stop:3,records:[
 {id:'one',ts:now,type:'feed',kind:'奶粉',ml:90},
 {id:'two',ts:now,type:'diaper',kind:'尿'},
 {id:'three',ts:now,type:'sleep',minutes:12},
 {id:'four',ts:now,type:'photo',photoDate:day,photoPath:'/private.jpg'},
 {id:'five',ts:now,type:'note',text:'private note',family:false}]}
 storage.set('baby-record-v1',structuredClone(old))
 require(root+'/pages/timeline/timeline')
 p.onShow()
 await wait()
 assert(p.data.sharedMode&&p.data.house.write)

 assert.equal(p.data.summary.feedMl,90)
 assert.equal(p.data.sharedView.week.sleep,12)
 assert.equal(p.data.summary.diaperTotal,1)
 p.chooseFeed(event({ml:120}));p.confirmFeed();await wait()
 assert.equal(p.data.summary.feedMl,210)
 assert.equal(p.data.sharedView.week.milk,210)
 const timeline=p
 p.onHide()
 require(root+'/pages/journey/journey')
 p.onShow();await wait()
 const check=(expected)=>{
 assert.equal(p.data.cards.find(c=>c.date===day).logs.length,expected)
 assert(p.data.cards.some(c=>c.pics.some(x=>x.id==='four')))
 assert(p.data.growthList.some(x=>x.title.includes('private note')))
 }
 check(4)
 let previewed
 wx.previewImage=options=>{previewed=options.current}
 p.preview(event({id:'four'}))
 assert.equal(previewed,'/private.jpg')
 wx.cloud.callFunction=async()=>{throw Error('offline')}
 p.refreshFamily();await wait();check(3)
 p.onHide()
 const journey=p
 p=timeline
 p.onShow();await wait()
 assert.equal(p.data.summary.feedMl,90)
 assert(p.data.house.offline)
 p.onHide()
 const scope=require(root+'/utils/localScope')
 scope.bind()
 a.set('another','a'.repeat(32))
 a.select(true)
 p.onShow();await wait()
 assert.equal(p.data.sharedView,null)
 p.onHide()
 p=journey
 p.onShow();await wait()
 assert(!p.data.cards.some(c=>c.pics.some(x=>x.id==='four')))
 assert(!p.data.growthList.some(x=>x.title.includes('private note')))
 p.onHide()
 assert.deepEqual(storage.get('baby-record-v1'),old)
 assert(!JSON.stringify([...db.values()]).includes('private note'))
 console.log('unified history OK')
}
test().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>p?.onHide())
