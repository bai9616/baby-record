let now=Date.parse('2026-12-20T08:00:00+08:00')
Date.now=()=>now
const assert=require('node:assert/strict')
const {handle}=require('../cloudfunctions/tinyFamily/core')
const cloud=new Map(),device=new Map()
const tx={get:async k=>structuredClone(cloud.get(k)??null),set:async(k,v)=>cloud.set(k,structuredClone(v)),remove:async k=>cloud.delete(k)}
let user='a',offline=false,writes=true
const mode=require('../miniprogram/utils/accountMode')
Object.assign(mode,{enabled:true,env:'fiction'})
global.wx={
 getStorageSync:k=>structuredClone(device.get(k)),
 setStorageSync:(k,v)=>{if(!writes)throw Error('full');device.set(k,structuredClone(v))},
 removeStorageSync:k=>device.delete(k),getStorageInfoSync:()=>({keys:[...device.keys()]}),
 getFileSystemManager:()=>({}),showModal:o=>o.success({confirm:true}),
 cloud:{init(){},async callFunction({data}){
   if(offline)throw Error('offline')
   try{return {result:await handle(tx,user,data)}}
   catch(err){return {result:{error:err.userMessage}}}
 }}
}
const auth=require('../miniprogram/utils/session')
const scope=require('../miniprogram/utils/localScope')
const store=require('../miniprogram/utils/store')
let page
global.Page=p=>{page=p;p.setData=(x,cb)=>{Object.assign(p.data,x);cb?.()}}
require('../miniprogram/pages/timeline/timeline')
const event=dataset=>({currentTarget:{dataset}})
const wait=()=>new Promise(r=>setImmediate(r))
async function login(u){
  user=u
  const a=await auth.call('register','',{confirm:true})
  auth.set(a.session,a.profile.number)
  auth.select(true)
}

async function test(){
 Object.assign(mode,{dual:true,familyOnly:true})
 wx.showToast=x=>{throw Error(x.title)}
 wx.switchTab=o=>{assert.equal(o.url,'/pages/journey/journey')}
 await login('a')
 const timeline=page
 require('../miniprogram/pages/journey/journey')
 const journey=page
 journey.showRecords()
 assert.equal(journey.data.first,true)
 journey.station(event({i:3}))
 journey.setData({setup:{name:'test',relation:'妈妈',mode:'formula'},picked:'2026-11-01'})
 auth.select(false)
 journey.confirmBirth()
 assert.equal(journey.data.needsFamily,true)
 await auth.request('link',{baby:'test',confirm:true})
 const g=await auth.request('create',{name:'A',confirm:true})
 await auth.request('share',{scope:g.scope,baby:'test',guardian:true,confirm:true})
 auth.select(true)
 now+=360000
 timeline.onShow()
 await wait()
 try{
   assert.equal(timeline.data.house.write,true)
   assert.equal(timeline.data.feeding.mode,'formula')
   for(const [kind,v] of [['喝水',20],['水奶',110]]){
     timeline.openLate(event({tab:'feed'}))
     timeline.lateInput({currentTarget:{dataset:{k:'time'}},detail:{value:require('../miniprogram/utils/sharedLedger').time(now-60000)}})
     timeline.lateSeg(event({k:'feedKind',v:kind}))
     timeline.lateCustomMl({detail:{value:String(v)}})
     timeline.saveLate(event({}))
     await wait()
     assert.equal(timeline.data.late,null)
     now+=60000
   }
   assert.equal(timeline.data.summary.feedMl,110)
   assert.equal(timeline.data.summary.feedCount,1)
   assert.equal(timeline.careData().records.find(x=>x.kind==='喝水').ml,20)
   const scopeId=timeline.data.house.scope
   const row=[...timeline.ledger.rows.values()].find(r=>r.type==='readyMilk')
   assert.ok(row)
   const state={token:auth.token(),scope:scopeId}
   const links=require('../miniprogram/utils/photoTimeline').dayGroups({baby:{},records:require('../miniprogram/utils/pastView').care([row])},{linkLogs:true})
   const day=Object.values(links).find(d=>d.logLinks?.length)
   assert.ok(day)
   timeline.onHide()
   journey.albumState=state
   journey.setData({cards:[day],album:true,albumWrite:true})
   let routed=false
   wx.switchTab=o=>{assert.equal(o.url,'/pages/timeline/timeline');routed=true}
   journey.editLog(event({date:day.date,index:0}))
   assert.ok(routed)
   timeline.onShow()
   await wait()
   assert.equal(timeline.data.late?.editId,row.id)
   assert.equal(timeline.data.late.customMl,'110')
   timeline.setData({late:{...timeline.data.late,customMl:'125'}})
   timeline.onPageScroll({scrollTop:156})
   let restored
   wx.pageScrollTo=o=>{restored=o.scrollTop}
   timeline.onHide()
   timeline.onShow()
   await wait()
   assert.equal(timeline.data.late?.customMl,'125')
   assert.equal(restored,156)
   timeline.onHide()
   timeline.returnState.late.version=-1
   const toast=wx.showToast
   let rejected=false
   wx.showToast=o=>{rejected=o.title.includes('变化')}
   timeline.onShow()
   await wait()
   wx.showToast=toast
   assert.ok(rejected&&!timeline.data.late)
   timeline.setData({late:null})
   timeline.openLate(event({tab:'diaper'}))
   timeline.setData({late:{...timeline.data.late,note:'虚构未保存输入'}})
   timeline.onHide()
   assert.equal(timeline.data.late,null)
   timeline.onShow()
   await wait()
   assert.equal(timeline.data.late?.note,'虚构未保存输入')
   timeline.onHide()
   timeline.returnState.scope='different-test-family'
   timeline.onShow()
   await wait()
   assert.equal(timeline.data.late,null)
   const old=await handle(tx,user,{action:'account',op:'household',session:auth.token(),command:'pull',scope:scopeId,cursor:0})
   assert.deepEqual(old.rows.map(r=>r.type),['food','milk'])
   assert.equal(old.rows[0].value,'喝水 20 ml')
   assert.equal(old.rows[1].value,110)
   const current=await auth.request('pull',{scope:scopeId,cursor:0})
   assert.deepEqual(current.rows.map(r=>r.type),['water','readyMilk'])
   const photo='data:image/jpeg;base64,/9j/AAAA'
   await auth.request('postMoment',{scope:scopeId,opId:'demo_photo_001',confirm:true,text:'fixture',photo,stage:3})
   const idx=await auth.request('moments',{scope:scopeId,indexOnly:true})
   assert.equal(idx.posts[0].hasPhoto,true)
   assert.equal(idx.posts[0].photo,undefined)
   assert.equal(await require('../miniprogram/pages/journey/album').imageFor({scope:scopeId,token:auth.token(),fullRevision:idx.revision},idx.posts[0]),photo)
 }finally{timeline.onHide()}
 const album=require('../miniprogram/pages/journey/album')
 const token=auth.token()
 const state=journey.albumState={token,posts:[],scope:'scope'}
 journey.setData({calendar:true,album:true,stop:3})
 const request=auth.request
 auth.request=async (cmd,args)=>{
   if(cmd==='status')return {member:true,baby:'test',scope:'scope'}
   const n=args.page??2
   return {page:n,revision:2,write:true,posts:[{id:'p'+n,own:true,text:'t',photo:'data:image/jpeg;base64,mock',at:now,stage:3,kind:'story'}]}
 }
 await album.refresh(journey)
 assert.equal(state.posts.length,3,journey.data.albumError)
 assert.ok(!JSON.stringify(journey.data).includes('base64,mock'))
 await album.refresh(journey)
 assert.equal(state.posts.length,3)
 album.edit(journey,'p0')
 assert.equal(journey.data.growthSheet.page,0)
 auth.request=request
 journey.onHide()
 assert.equal(journey.data.cards.length,0)
 auth.set(null)
 journey.showRecords()
 assert.equal(journey.data.needsFamily,true)
 console.log('PASS R052 family flow')
}
test().catch(err=>{console.error(err);process.exitCode=1})
