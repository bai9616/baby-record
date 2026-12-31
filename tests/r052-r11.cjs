const assert=require('node:assert/strict')
const root=process.env.TJ_UNIFIED_ROOT||'../miniprogram'
const mode=require(root+'/utils/accountMode')
if(process.env.TJ_UNIFIED_ROOT){
 assert.ok(mode.enabled&&mode.dual&&mode.familyOnly&&mode.env)
 assert.equal(!!mode.gate,false)
 console.log('PASS candidate enabled=true dual=true familyOnly=true gate=false env configured')
}else Object.assign(mode,{enabled:true,dual:true,familyOnly:true,env:'mock'})
const storage=new Map(),token='a'.repeat(32),profile={number:'b'.repeat(32)}
const calls=[]
let release,offline=false
global.wx={getFileSystemManager:()=>({}),getStorageSync:k=>storage.get(k),getStorageInfoSync:()=>({keys:[...storage.keys()]}),
 setStorageSync:(k,v)=>storage.set(k,v),removeStorageSync:k=>storage.delete(k),
 cloud:{init(){},callFunction:async({data})=>{
  calls.push(data.op)
  if(offline)throw Error('offline')
  if(data.op==='logout')return {result:{loggedOut:true}}
  return new Promise(resolve=>release=result=>resolve({result}))
 }}}
const auth=require(root+'/utils/session'),resume=require(root+'/utils/resumeFamily')
const page=()=>({data:{},setData(v){Object.assign(this.data,v)}})
async function run(){
 let me
 global.Page=x=>{me=x}
 require(root+'/pages/me/me')
 assert.equal(me.data.accountMode,true)
 assert.equal(me.data.rememberLogin,false)
 assert.equal(typeof me.revokeAll,'function')
 assert.equal(typeof me.startLogin,'function')
 auth.remember(token)
 const a=page(),b=page()
 let shown=0
 const ready=()=>{shown++}
 const tasks=[resume(a,ready,'journey'),resume(b,ready,'timeline')]
 assert.deepEqual(calls,['read'])
 release({profile,family:{member:true,baby:'sample',scope:'x'}})
 await Promise.all(tasks)
 assert.equal(shown,2)
 assert.equal(a.data.resumeMessage,'')
 assert.equal(b.data.resumeMessage,'')
 assert.equal(auth.selected(),true)
 assert.equal(require(root+'/utils/onboarding').needed({baby:{},records:[],stop:-1}),true)
 auth.set(null)
 const bad=Promise.all([resume(a,ready,'journey'),resume(b,ready,'timeline')])
 release({error:'请重新登录'})
 await bad
 assert.equal(auth.stored(),null)
 assert.equal(a.data.resumeLogin,true)
 assert.equal(b.data.resumeLogin,true)
 assert.equal(a.data.resumeRetry,false)
 assert.equal(shown,2)
 auth.set(token,profile.number)
 auth.remember(token)
 offline=true
 const mine={...me,...page(),session:token}
 mine.logout()
 await auth.flush()
 assert.equal(auth.stored(),null)
 assert.equal(auth.token(),null)
 assert.deepEqual(auth.pending(),[token])
 offline=false
 await auth.flush()
 assert.deepEqual(auth.pending(),[])
 assert.equal(calls.filter(x=>x==='logout').length,2)
 console.log('PASS concurrent cold start, onboarding, expired token, offline logout and retry')
}
const watchdog=setTimeout(()=>{console.error('unfinished startup');process.exitCode=1},5000)
run().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>clearTimeout(watchdog))
