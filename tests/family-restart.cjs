const assert=require('node:assert/strict')
const fs=require('node:fs')
const {handle}=require('../cloudfunctions/tinyFamily/core')
const db=new Map(),storage=new Map()
const tx={get:async k=>structuredClone(db.get(k)??null),set:async(k,v)=>db.set(k,structuredClone(v)),remove:async k=>db.delete(k)}
let p
global.Page=x=>{p=x;p.setData=(v,cb)=>{Object.assign(p.data,v);cb?.()}}
global.wx={pageScrollTo(){},hideLoading(){},getFileSystemManager:()=>({}),cloud:{init(){},callFunction:async({data})=>{
    try{return {result:await handle(tx,'fixture',data)}}
    catch(e){return {result:{error:e.userMessage||'服务暂不可用'}}}
  }},
  getStorageInfoSync:()=>({keys:[...storage.keys()]}),getStorageSync:k=>storage.get(k),
  setStorageSync:(k,v)=>storage.set(k,v),showModal:o=>o.success({confirm:true})}
const root=process.env.TJ_UNIFIED_ROOT||'../miniprogram'
if(!process.env.TJ_UNIFIED_ROOT)Object.assign(require(root+'/utils/accountMode'),{enabled:true,env:'fixture'})
const a=require(root+'/utils/session')
const wait=()=>new Promise(r=>setImmediate(r))
const event=dataset=>({currentTarget:{dataset}})

const path=require('node:path')
const base=path.resolve(__dirname,root)
function restart(){
  p?.onHide()
  for(const k of Object.keys(require.cache))if(k.startsWith(base+path.sep))delete require.cache[k]
  if(!process.env.TJ_UNIFIED_ROOT)Object.assign(require(root+'/utils/accountMode'),{enabled:true,env:'fixture'})
}
async function open(page){
  require(root+'/pages/'+page+'/'+page)
  await p.onShow()
  await wait()
}
async function test(){
 const old=require(path.join(process.env.TJ_PREVIOUS||base,'utils/store'))
 const data=old.load()
 const now=Date.now(),day=old.todayStr()
 data.baby={birth:day,name:'Sample'}
 data.stage='born';data.stop=3
 data.records=[
  {id:'milk',ts:now,type:'feed',kind:'奶粉',ml:90},
  {id:'old',ts:now,type:'photo',photoPath:'/private.jpg',photoDate:day},
  {id:'diaper',ts:now,type:'diaper',kind:'尿'},
  {id:'sleep',ts:now,type:'sleep',minutes:15}]
 old.save(data)
 const snapshot=structuredClone(storage.get(old.KEY))
 const r=await a.call('register','',{confirm:true,remember:true})
 a.set(r.session,r.profile.number)
 a.remember(r.session,false,true)
 await a.request('create',{name:'A',confirm:true,startSharing:true,baby:'Sample',guardian:true})
 a.select(true)
 await open('timeline')
 assert.equal(p.data.summary.feedMl,90)
 p.chooseFeed(event({ml:120}));p.confirmFeed();await wait()
 assert.equal(p.data.summary.feedMl,210)
 require(root+'/utils/localScope').bind()
 for(const selected of [true,false]){
  a.select(selected)
  restart()
  await open('journey')
  assert(p.data.cards?.some(c=>c.pics.some(x=>x.id==='old')),'cold launch lost photo')
  p.onHide()
  await open('timeline')
  assert.equal(p.data.summary.feedMl,210)
  assert.equal(p.data.summary.diaperTotal,1)
  assert.equal(p.data.sharedView.today.sleep,15)
  assert.deepEqual(storage.get(old.KEY),snapshot)
 }
 const online=wx.cloud.callFunction
 // The dual package must recover after the former 24-hour boundary in one call.
 restart()
 Object.assign(require(root+'/utils/accountMode'),{dual:true})
 const sessionKey='session:'+r.session
 const remembered=db.get(sessionKey)
 assert.equal(remembered.persistent,true)
 remembered.issuedAt=Date.now()-366*86400000
 let requests=[]
 wx.cloud.callFunction=async args=>{
   requests.push(args.data.op)
   return online(args)
 }
 await open('journey')
 assert.deepEqual(requests,['read'])
 restart()
 Object.assign(require(root+'/utils/accountMode'),{dual:true})
 let release
 wx.cloud.callFunction=args=>new Promise(resolve=>{release=()=>resolve(online(args))})
 const deadline=setTimeout(()=>{console.error('startup stalled');process.exitCode=1},4000)
 const pending=open('journey')
 await wait()
 assert.equal(p.data.resumeMessage,'pending')
 assert.ok(!p.data.cards?.length)
 await new Promise(resolve=>setTimeout(resolve,710))
 assert.equal(p.data.resumeMessage,'pending')
 assert.equal(p.data.slowResume,true)
 assert.ok(!p.data.cards?.length)
 release()
 await pending
 clearTimeout(deadline)
 await wait()
 assert.equal(p.data.resumeMessage,'')
 console.log('PASS delayed startup hint, no cached rows before authorization')
 assert.equal(db.get(sessionKey).persistent,true)
 assert.equal(db.get(sessionKey).until,undefined)
 assert.ok(p.data.albumWrite)
 assert.ok(p.albumState.care.length)
 assert.equal(p.data.resumeMessage,'')
 assert.deepEqual(storage.get(old.KEY),snapshot)
 wx.cloud.callFunction=online
 restart()
 wx.cloud.callFunction=async()=>{throw Error('offline')}
 await open('timeline')
 assert(p.data.resumeRetry)
 assert(!p.data.sharedView)
 assert.deepEqual(storage.get(old.KEY),snapshot)
 wx.cloud.callFunction=online
 await p.onShow();await wait()
 assert.equal(p.data.summary.feedMl,210)
 restart()
 const releases=[]
 wx.cloud.callFunction=async args=>{
   await new Promise(resolve=>{releases.push(resolve)})
   return online(args)
 }
 require(root+'/pages/journey/journey')
 const launch=p.onShow()
 p.onHide()
 assert.ok(releases.length)
 releases.forEach(resolve=>resolve())
 await launch
 assert(!require(root+'/utils/session').token())
 assert(!p.data.cards?.length)
 wx.cloud.callFunction=online
 restart()
 db.delete('session:'+r.session)
 await open('journey')
 assert.match(p.data.resumeMessage,/重新登录/)
 assert.deepEqual(storage.get(old.KEY),snapshot)
 for(const name of ['journey','timeline']){
   const template=fs.readFileSync(path.join(base,'pages',name,name+'.wxml'),'utf8')
   assert.doesNotMatch(template,/回本机|切换到家庭/)
 }
 assert(!JSON.stringify([...db.values()]).includes('/private.jpg'))
 console.log('upgrade, create, restart, selection recovery OK')
}
test().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>p?.onHide())
