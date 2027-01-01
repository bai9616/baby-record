const assert=require('node:assert/strict')
const root=process.env.TJ_UNIFIED_ROOT||'../miniprogram'
const mode=require(root+'/utils/accountMode')
if(process.env.TJ_UNIFIED_ROOT){
 assert.ok(mode.enabled&&mode.dual&&mode.familyOnly&&mode.env)
 assert.equal(!!mode.gate,false)
 console.log('PASS candidate enabled=true dual=true familyOnly=true gate=false env configured')
}else Object.assign(mode,{enabled:true,dual:true,familyOnly:true,env:'mock'})
const storage=new Map(),token='a'.repeat(32),profile={number:'b'.repeat(32)}
const calls=[],requests=[]
let release,offline=false
global.wx={getFileSystemManager:()=>({}),getStorageSync:k=>storage.get(k),getStorageInfoSync:()=>({keys:[...storage.keys()]}),
 setStorageSync:(k,v)=>storage.set(k,v),removeStorageSync:k=>storage.delete(k),
 cloud:{init(){},callFunction:async({data})=>{
  calls.push(data.op);requests.push(data)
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
 assert.equal(me.data.rememberLogin,undefined)
 assert.equal(typeof me.revokeAll,'function')
 assert.equal(typeof me.startLogin,'function')
 auth.remember(token)
 const a=page(),b=page()
 let shown=0
 const ready=()=>{shown++}
 const tasks=[resume(a,ready,'journey'),resume(b,ready,'timeline')]
 assert.deepEqual(calls,['read'])
 assert.notEqual(requests[0].remember,true)
 release({profile,family:{member:true,baby:'sample',scope:'x'}})
 await Promise.all(tasks)
 assert.equal(shown,2)
 assert.equal(a.data.resumeMessage,'')
 assert.equal(b.data.resumeMessage,'')
 assert.equal(auth.selected(),true)
 assert.equal(require(root+'/utils/onboarding').needed({baby:{},records:[],stop:-1}),false)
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
 const key='tinyjar-revoke-outbox-v1'
 storage.set(key,{invalid:true})
 assert.equal(auth.stored().token,token)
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
 storage.set(key,[token,null,7,'bad',token])
 assert.deepEqual(auth.pending(),[token])
 await auth.flush()
 assert.deepEqual(storage.get(key),[])
 let current,redirect
 global.Page=x=>{current=x}
 wx.switchTab=o=>{redirect=o.url}
 const S=require(root+'/utils/store')
 const initial=S.load
 S.load=()=>({records:[],baby:{},stop:-1})
 for(const name of ['settings','growth']){
   require(root+'/pages/'+name+'/'+name)
   for(const logged of [false,true]){
     auth.set(logged?token:null,logged?profile.number:null)
     redirect=''
     current.onShow.call({setData(){assert.fail('secondary data rendered')}})
     assert.equal(redirect,logged?'/pages/journey/journey':'/pages/me/me')
   }
 }
 const previousLogouts=calls.filter(x=>x==='logout').length
 const disk={getStorageSync:wx.getStorageSync,setStorageSync:wx.setStorageSync,removeStorageSync:wx.removeStorageSync}
 auth.set(token,profile.number)
 auth.remember(token,false,true)
 mine.session=token
 offline=true
 for(const k of Object.keys(disk))wx[k]=()=>{throw Error('storage unavailable')}
 await mine.logout()
 assert.equal(auth.token(),null)
 assert.equal(auth.stored(),null)
 assert.ok(auth.pending().includes(token))
 Object.assign(wx,disk)
 assert.equal(auth.stored(),null)
 offline=false
 await auth.flush()
 assert.equal(auth.pending().length,0)
 assert.equal(auth.stored(),null)
 assert.equal(calls.filter(x=>x==='logout').length,previousLogouts+2)
 auth.set('d'.repeat(32),profile.number)
 const db={stage:'born',baby:{birth:'2024-01-01'},records:[]}
 const F=require(root+'/utils/feeding')
 F.configure(db,'local','born','breast')
 S.load=()=>db
 assert.equal(require(root+'/utils/onboarding').secondary(),false)
 assert.throws(()=>require(root+'/utils/feedingPage').apply(db,'local',{action:'save',items:[{method:'formula',ml:120}],id:'fixture'}),/纯母乳/)
 require(root+'/pages/record/record')
 const record={...current,...page()}
 let tip
 wx.showToast=o=>{tip=o.title}
 Object.assign(record.data,{type:'feed',date:'2024-01-02',time:'10:05',feedKind:'奶粉',ml:120})
 record.onShow()
 assert.equal(record.data.feedKind,'母乳')
 record.data.feedKind='奶粉'
 S.commitLatest=f=>f(db)
 assert.equal(record.saveFeed(),false)
 assert.match(tip,/纯母乳/)
 assert.equal(db.records.length,0)
 const feedPage=require(root+'/utils/feedingPage')
 const item={method:'formula',ml:100}
 const old={id:'edit',type:'feed',ts:Date.now()-60000,kind:'母乳',items:[{method:'direct',leftMs:60000,rightMs:0}]}
 db.records=[old]
 const edit={action:'save',id:old.id,ts:old.ts,items:[item],edit:true}
 assert.throws(()=>feedPage.apply(db,'local',edit),/纯母乳/)
 assert.equal(db.records[0].items[0].method,'direct')
 db.records=[{...old,kind:'奶粉',items:[{method:'formula',ml:80}]}]
 feedPage.apply(db,'local',edit)
 assert.equal(db.records[0].items[0].ml,100)
 assert.throws(()=>feedPage.apply({records:[]},'local',{...edit,edit:false}),/设置/)
 assert.equal(F.view({records:[{type:'feed',kind:'水奶',ml:90}]},'local').mode,null)
 console.log('PASS storage throws, retry, unset formula, breast edit rejection, historical formula edit')
 S.load=initial
 console.log('PASS damaged logout queue, direct settings and growth, formula backfill guard')
 console.log('PASS concurrent cold start, onboarding, expired token, offline logout and retry')
}
const watchdog=setTimeout(()=>{console.error('unfinished startup');process.exitCode=1},5000)
run().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>clearTimeout(watchdog))
