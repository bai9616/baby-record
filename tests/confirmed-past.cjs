const assert=require('node:assert/strict')
const fs=require('node:fs'),vm=require('node:vm')
const file=require.resolve((process.env.TJ_DUAL_ROOT||__dirname+'/..')+'/cloudfunctions/tinyFamily/index')
const local=require('node:module').createRequire(file)
const env={TINYJAR_APPID:'fixture'}
if(!process.env.TJ_DUAL_ROOT)env.TINYJAR_FAMILY_MODE='dual'
let caller='',fail=false
const sdk={
  init(){},getWXContext:()=>({APPID:'fixture',OPENID:caller}),
  database:()=>({async runTransaction(fn){
    const staged=structuredClone(db)
    const result=await fn({collection:()=>({doc:k=>({
      get:async()=>({data:staged.get(k)??null}),
      set:async({data})=>{if(fail&&k.startsWith('house:'))throw Error('interrupt');staged.set(k,structuredClone(data))},
      remove:async()=>staged.delete(k)
    })})})
    db=staged
    return result
  }})
}
const entry={}
vm.runInNewContext(fs.readFileSync(file,'utf8'),{exports:entry,require:k=>k==='wx-server-sdk'?sdk:local(k),process:{env}})

const root=process.env.TJ_UNIFIED_ROOT||'../miniprogram'
const L=require(root+'/utils/sharedLedger')
let db=new Map()
const storage=new Map(),sessions={},members={}
const now=Date.now(),today=L.day(now),ts=L.start(today)-600000
let user='A',page
const api=async(u,e)=>{
 caller=u
 const r=await entry.main({action:'account',op:'household',session:sessions[u]?.session,scope:members[u]?.scope,...e})
 if(r.error)throw Error(r.error)
 return structuredClone(r)
}
const run=(u,command,args={})=>api(u,{command,...args})
async function status(u){return members[u]=await run(u,'status')}
const wait=()=>new Promise(r=>setImmediate(r))
global.wx={getFileSystemManager:()=>({}),hideLoading(){},getStorageInfoSync:()=>({keys:[...storage.keys()]}),
 getStorageSync:k=>structuredClone(storage.get(k)),setStorageSync:(k,v)=>storage.set(k,structuredClone(v)),
 cloud:{init(){},callFunction:async({data})=>({result:await api(user,data)})}}
global.Page=p=>{page=p;p.setData=(v,cb)=>{Object.assign(p.data,v);cb?.()}}
const auth=require(root+'/utils/session')
if(!process.env.TJ_UNIFIED_ROOT)Object.assign(require(root+'/utils/accountMode'),{enabled:true,env:'fixture'})
const original={baby:{name:'Sample',birth:L.day(ts)},stage:'born',stop:3,records:[
 {id:'milk',type:'feed',kind:'奶粉',ml:130,ts},
 {id:'sleep',type:'sleep',minutes:15,ts},
 {id:'n',type:'note',text:'first smile',ts},
 {id:'p',type:'photo',photoPath:'/local-only.jpg',place:'private place',ts},
 {id:'secret',type:'note',family:false,text:'private diary',ts},
 {id:'d',type:'diaper',kind:'尿',ts:now}]}
async function test(){
 for(const u of 'ABCD')sessions[u]=await api(u,{op:'register',confirm:true})
 await run('A','create',{name:'A',confirm:true,guardian:true,baby:'Sample',startSharing:true})
 await status('A')
 for(const u of 'BCD'){
   const preset=u==='D'?'viewer':'writer'
   const {code}=await run('A','invite',{preset,...(u==='D'?{startDay:today,endDay:today}:{})})
   await run(u,'join',{code,name:u,acceptPreset:preset,confirm:true})
   const member=(await status('A')).members.find(x=>x.name===u).id
   await run('A','approve',{member,preset})
   if(u==='C')await run('A','role',{member,role:'admin'})
   await status(u)
 }
 const {plan}=require(root+'/pages/family/past')
 const {rows,birth}=plan(original)
 assert.equal(rows.length,5)
 assert.equal(plan(original,true).rows.length,6)
 const photo=rows.find(r=>r.type==='photo')
 delete photo.path
 photo.image='data:image/jpeg;base64,/9j/AAAA'
 const begin={guardian:true,count:rows.length,birth,confirm:true}
 for(const u of 'BCD')await assert.rejects(run(u,'pastBegin',begin))
 await assert.rejects(run('A','pastBegin',{...begin,confirm:false}))
 const {batch}=await run('A','pastBegin',begin)
 const part={batch,page:0,confirm:true,rows:rows.slice(0,4)}
 fail=true
 await assert.rejects(run('A','pastAppend',part))
 assert(![...db.keys()].some(k=>k.startsWith('past:')))
 fail=false
 await run('A','pastAppend',part)
 await assert.rejects(run('A','pastAppend',part))
 await assert.rejects(run('A','pastFinish',{batch,confirm:true}))
 await assert.rejects(run('B','pastRead',part))
 await run('A','pastAppend',{...part,page:1,rows:rows.slice(4)})
 await run('A','pastFinish',{batch,confirm:true})
 assert.deepEqual(await run('B','pastRead',part),await run('C','pastRead',part))
 assert.equal((await run('D','pastRead',part)).rows.length,0)
 assert.equal((await run('D','pastRead',{batch,page:1})).rows.length,1)
 assert.equal((await run('B','pastPhoto',{batch,page:0,index:3})).image,photo.image)
 await assert.rejects(run('D','pastPhoto',{batch,page:0,index:3}))
 assert(!/private diary|private place|local-only/.test(JSON.stringify([...db.values()])))
 storage.set('baby-record-v1',original)
 const scope=require(root+'/utils/localScope')
 auth.set(sessions.A.session,sessions.A.profile.number)
 scope.bind()
 for(const u of 'ABC'){
   user=u
   auth.set(sessions[u].session,sessions[u].profile.number)
   auth.select(true)
   for(const name of ['timeline','journey']){
     const file=require.resolve(root+'/pages/'+name+'/'+name)
     delete require.cache[file];require(file)
     page.onShow()
     if(name==='timeline')assert.equal(page.data.familyLoading,true)
     await wait()
     if(name==='timeline'){
       assert.equal(page.data.sharedView.week.milk,130)
       assert.equal(page.data.sharedView.week.sleep,15)
       assert.equal(page.data.summary.diaperTotal,1)
       assert.equal(page.data.feedPresets.length,5)
       if(u==='A')assert.equal(page.data.feedPresets[0],130)
     }else{
       const card=page.data.cards.find(c=>c.date===L.day(ts))
       assert.equal(card.logs.length,2)
       assert.equal(card.pics.length,1)
       assert.equal(card.entries.filter(x=>x.title.includes('first smile')).length,1)
       if(u!=='A')assert(!JSON.stringify(page.data).includes('private diary'))
     }
     page.onHide()
   }
 }
 assert.deepEqual(storage.get('baby-record-v1'),original)
 await run('A','remove',{member:members.B.member})
 await assert.rejects(run('B','pastPhoto',{batch,page:0,index:3}))
 await run('A','pastRemove',{batch,confirm:true})
 await assert.rejects(run('C','pastRead',part))
 await run('A','pastRemove',{batch,confirm:true})
 assert(![...db.keys()].some(k=>k.startsWith('past:')))
 user='A'
 auth.set(sessions.A.session,sessions.A.profile.number)
 const familyPage=require(root+'/pages/family/members')
 const p={visible:true,data:{family:await status('A')},setData(d){Object.assign(this.data,d)},async refresh(){this.data.family=await status('A')}}
 let prompts=[]
 wx.showModal=o=>o.success({confirm:prompts.shift()})
 prompts=[false,false]
 await familyPage.sharePast.call(p)
 assert(!p.data.family.past)
 const image={width:200,height:100,set src(path){assert.equal(path,'/local-only.jpg');this.onload()}}
 const canvas={createImage:()=>image,getContext:()=>({drawImage(){}}),toDataURL:()=>photo.image}
 wx.createSelectorQuery=()=>({in(){return this},select(){return this},fields(){return this},exec(cb){cb([{node:canvas}])}})
 prompts=[false,true]
 await familyPage.sharePast.call(p)
 assert(p.data.family.past?.live,p.data.pastProgress)
 assert(!JSON.stringify([...db.values()]).includes('private diary'))
 assert.deepEqual(storage.get('baby-record-v1'),original)
 prompts=[true]
 await familyPage.removePast.call(p)
 assert(!p.data.family.past)
 console.log('PASS consent, interrupted upload, owner/admin/writer parity, date limits, privacy, withdrawal')
}
test().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>page?.onHide())
