const assert=require('node:assert/strict')
const {handle}=require('../cloudfunctions/tinyFamily/core')
const db=new Map()
const tx={get:async k=>structuredClone(db.get(k)??null),set:async(k,v)=>db.set(k,structuredClone(v)),remove:async k=>db.delete(k)}
let now=Date.now()
const send=(op,session='',extra={})=>handle(tx,'test-user',{action:'account',op,session,persistent:true,...extra},now)
async function run(){
 const a=await send('register','',{confirm:true}),b=await send('login','',{confirm:true})
 assert.notEqual(a.session,b.session)
 const old=await send('login','',{confirm:true,persistent:false})
 let dated=await tx.get('session:'+old.session)
 assert.equal(dated.persistent,undefined)
 assert.equal((await send('read',old.session)).sessionPersistent,false)
 assert.equal((await tx.get('session:'+old.session)).persistent,undefined)
 assert.equal((await send('read',old.session,{confirmPersistent:true})).sessionPersistent,true)
 assert.equal((await tx.get('session:'+old.session)).persistent,true)
 now+=366*86400000
 for(const s of [a.session,b.session])assert.equal((await send('read',s)).profile.number,a.profile.number)
 await send('logout',a.session)
 await assert.rejects(send('read',a.session))
 assert.equal((await send('read',b.session)).profile.number,a.profile.number)
 const c=await send('login','',{confirm:true})
 await send('revokeAll',b.session,{confirm:true})
 for(const s of [b.session,c.session]){
   await assert.rejects(send('read',s))
   await assert.rejects(send('household',s,{command:'status'}))
 }
 const next=await send('login','',{confirm:true})
 assert.equal((await send('read',next.session)).profile.number,a.profile.number)
 console.log('PASS two independent sessions, day 366, device-only logout, global logout, profile + household denied, relogin')
 const memory=new Map()
 global.wx={getStorageSync:k=>memory.get(k),setStorageSync:(k,v)=>memory.set(k,v),removeStorageSync:k=>memory.delete(k),getStorageInfoSync:()=>({keys:[...memory.keys()]}),getFileSystemManager:()=>({}),env:{},cloud:{init(){},callFunction:async({data})=>{
  try{return {result:await send(data.op,data.session,data)}}catch(err){return {result:{error:err.message}}}
 }}}
 const root=process.env.TJ_UNIFIED_ROOT||'../miniprogram'
 Object.assign(require(root+'/utils/accountMode'),{enabled:true,dual:true,familyOnly:true,env:'mock'})
 const auth=require(root+'/utils/session')
 auth.remember(c.session);auth.set(c.session,a.profile.number)
 const account=require(root+'/pages/me/accountPage')
 const p={...account,data:{...account.data,profile:a.profile},session:c.session,setData(x){Object.assign(this.data,x)}}
 p.onHide()
 assert.equal(p.data.profile,null)
 assert.equal(p.data.restoring,true)
 await p.onShow()
 assert.equal(auth.token(),null);assert.equal(auth.stored(),null)
 assert.equal(p.data.restoring,false)
 const resume=require(root+'/utils/resumeFamily')
 auth.set(next.session,a.profile.number)
 for(let i=0;i<50;i++){
   const page={data:{resumeMessage:'pending',old:true},setData(v){Object.assign(this.data,v);assert.ok(this.data.resumeMessage||!this.data.old)}}
   resume(page,()=>page.setData({old:false}),i%2?'journey':'timeline')
   assert.equal(page.data.resumeMessage,'')
 }
 console.log('PASS revoked session on return, 50 guarded page transitions')
}
run().catch(err=>{console.error(err);process.exitCode=1})
