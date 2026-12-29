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
  await login('a')
  const db=store.load()
  db.baby.name='private'
  db.extension={unknown:true}
  store.save(db)
  scope.bind()
  const original=structuredClone(device.get(store.KEY))
  const draft='baby-record-r045-draft'
  wx.setStorageSync(scope.key(draft),'fiction')
  const cmd=auth.request
  await cmd('link',{baby:'shared',confirm:true})
  const group=await cmd('create',{name:'A',confirm:true})
  page.onShow()
  await wait()
  assert.equal(page.data.canStartSharing,true,page.data.sharedError)
  assert.equal(page.data.sharedView,null)
  assert.equal(page.data.sharedBabyName,'shared')
  page.startSharing()
  await wait()
  assert.equal(page.data.house.baby,'shared')
  assert.equal(page.data.house.write,true)
  page.onHide()
  const a=await cmd('status')
  const {code}=await cmd('invite',{scope:a.scope})
  auth.set(null)
  assert.equal(store.load().baby.name,'')
  assert.equal(wx.getStorageSync(scope.key(draft)),undefined)
  await login('b')
  assert.throws(()=>store.save(db),/profile changed/)
  assert.equal(store.load().baby.name,'')
  assert.equal(wx.getStorageSync(scope.key(draft)),undefined)
  const other=store.load()
  other.baby.name='other'
  store.save(other)
  scope.clear()
  assert.deepEqual(device.get('baby-record-v1'),original)
  await cmd('join',{code,name:'B',confirm:true})
  await login('a')
  const member=(await cmd('status')).members.find(x=>x.role==='pending').id
  await cmd('approve',{member,scope:a.scope})
  await login('b')
  await cmd('acceptRange',{scope:(await cmd('status')).scope,confirm:true})
  await login('a')
  await cmd('role',{member,role:'writer',scope:a.scope})
  assert.equal(store.load().baby.name,'private')
  assert.equal(wx.getStorageSync(scope.key(draft)),'fiction')
  const app={openFamilyFeeding:true}
  global.getApp=()=>app
  let opened=false
  page.selectComponent=()=>page.data.house&&page.data.sharedView?{reopenGuide(){opened=true}}:null
  page.onShow()
  await wait()
  assert(opened)
  assert.equal(page.data.house.name,'A')

  now+=6*3600000
  page.sharedRefresh()
  await wait()
  assert.equal(page.data.house.careForm,1)
  page.chooseFeed(event({ml:150}))
  page.confirmFeed()
  await wait()
  assert.equal(page.data.lastFeedMl,150)
  assert.equal(page.data.undo.kind,'family')
  page.openLate(event({tab:'feed'}))
  assert.equal(page.data.late.ml,150)
  const fill=patch=>page.setData({late:{...page.data.late,...patch}})
  fill({time:'10:00',feedKind:'辅食',food:'米糊',note:'家庭备注'})
  page.data.house.careForm=0
  page.saveLate(event({keep:1}))
  assert.match(page.data.late.error,/服务尚未更新/)
  assert.equal(page.data.sharedQueue.length,0)
  page.data.house.careForm=1
  writes=false
  page.saveLate(event({keep:1}))
  assert.equal(page.data.late.food,'米糊')
  assert(page.data.late.error)
  writes=true
  page.saveLate(event({keep:1}))
  await wait()
  assert(page.data.late.savedMsg,page.data.late.error)
  page.saveLate(event({keep:1}))
  assert(page.data.late.error)
  fill({tab:'diaper',time:'11:00',diaperKind:'混合',note:''})
  page.saveLate(event({}))
  await wait()
  page.openLate(event({tab:'sleep'}))
  page.saveLate(event({}))
  await wait()
  assert.equal(page.data.late,null)
  for(const [type,n] of [['sleep',1],['diaper',1],['feed',2]]){
    page.openDetail(event({type}))
    assert.equal(page.data.detail.rows.length,n,type)
  }
  const food=page.data.detail.rows.find(r=>r.kind==='辅食')
  assert.equal(food.note,'家庭备注')
  page.editDetail(event({id:food.id}))
  fill({food:'南瓜泥'})
  page.saveLate(event({}))
  await wait()
  assert.equal(page.data.late,null)
  page.openBatch()
  Object.assign(page.data.batch,{times:'09:10 09:40',mls:'110 120'})
  page.batchPreview(false)
  page.confirmBatch()
  await wait()
  assert.equal(page.data.batch,null,JSON.stringify(page.data.batch))
  assert.equal(page.data.summary.feedMl,380)
  page.showMilkReview()
  assert(page.data.milkReview)
  assert.deepEqual(device.get(store.KEY),original)
  page.editPresets()
  page.onInput({currentTarget:{dataset:{k:'presetText'}},detail:{value:'100,130,155'}})
  page.savePresets()
  assert.deepEqual(page.data.feedPresets,[100,130,155])
  assert.deepEqual(device.get(store.KEY),{...original,feedPresets:[100,130,155]})
  page.onHide()
  assert.equal(page.data.detail,null)
  await login('b')
  page.onShow()
  await wait()
  page.openDetail(event({type:'feed'}))
  assert(page.data.detail.rows.some(r=>r.food==='南瓜泥'&&r.note==='家庭备注'))
  assert.equal(page.data.detail.stats.ml,380)
  assert.equal(page.data.summary.feedCount,3)
  assert.equal(page.data.detail.rows.find(r=>r.food==='南瓜泥').canChange,false)
  assert(page.data.groups[0].items.some(x=>x.title.includes('南瓜泥')))
  assert.equal(page.data.week.total.ml,380)
  assert.equal(page.data.summary.diaperTotal,1)
  assert.equal(page.data.sharedView.today.sleep,60)
  page.closeDetail()
  page.onFeeding({detail:{action:'skip'}})
  await wait()
  assert.equal(page.data.feeding.status,'skipped')
  page.onFeeding({detail:{action:'configure',mode:'mixed'}})
  await wait()
  assert.equal(page.data.feeding.mode,'mixed')
  page.onFeeding({detail:{action:'save',id:'mixed-150',ts:now,items:[{method:'direct',leftMs:60000,rightMs:0},{method:'formula',ml:150}]}})
  await wait()
  assert.equal(page.data.lastFeedMl,150,page.data.feedingError)
  page.openLate(event({tab:'feed'}))
  assert.equal(page.data.late.ml,150)
  now+=60000
  page.chooseFeed(event({ml:120}))
  page.confirmFeed()
  await wait()
  assert.equal(page.data.feeding.amounts.formula,120)
  console.log('PASS common care form, storage failure, batch, details, cross-account sync, presets')
}
test().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>page.onHide())
