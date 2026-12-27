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
global.Page=p=>{page=p;p.setData=x=>Object.assign(p.data,x)}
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
  page.onShow()
  await wait()
  assert.equal(page.data.house.name,'A')
  page.sharedInput({detail:{value:'120'}})
  writes=false
  page.sharedAdd(event({type:'milk'}))
  assert.equal(page.data.sharedDraft,'120')
  writes=true
  page.sharedAdd(event({type:'milk'}))
  await wait()
  assert.equal(page.data.sharedView.today.milk,120)
  page.onHide()
  assert.equal(page.data.sharedView,null)
  await login('b')
  page.onShow()
  await wait()
  assert.equal(page.data.sharedView.today.milk,120)
  offline=true
  page.sharedAdd(event({type:'diaper',value:'混合'}))
  await wait()
  assert.equal(page.data.sharedQueue.length,1)
  page.onHide()
  offline=false
  page.onShow()
  await wait()
  assert.equal(page.data.sharedQueue.length,0)
  assert.equal(page.data.sharedView.today.diapers,1)
  page.onHide()
  await login('a')
  page.onShow()
  await wait()
  assert.equal(page.data.sharedView.today.diapers,1)
  assert.deepEqual(device.get('baby-record-v1'),original)
  console.log('Page A -> B -> A, local lock, storage failure, offline retry OK')
}
test().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>page.onHide())
