const assert=require('node:assert/strict')
const {handle}=require('../cloudfunctions/tinyFamily/core')
const L=require('../miniprogram/utils/sharedLedger')
const auth=require('../miniprogram/utils/session')
const data=new Map(),tokens={},scopes={}
let now=L.start('2026-12-23'),n=0
const tx={get:async k=>structuredClone(data.get(k)??null),set:async(k,v)=>data.set(k,structuredClone(v)),remove:async k=>data.delete(k)}
const api=(u,op,extra={})=>handle(tx,u,{action:'account',op,session:tokens[u],...extra},now)
const run=(u,command,extra={})=>api(u,'household',{command,scope:scopes[u],...extra})
async function status(u){
  const s=await run(u,'status')
  scopes[u]=s.scope
  return s
}
const send=(u,body)=>run(u,'record',{opId:'sample_'+(++n+100),...body})
const add=(u,type,value,ts=now)=>send(u,{kind:'add',row:{type,value,ts}})
const pull=async u=>(await run(u,'pull')).rows.filter(x=>!x.deleted)
const count=async u=>L.summary(await pull(u),0,now+1)
async function test(){
  for(const u of ['A','B','C'])tokens[u]=(await api(u,'register',{confirm:true})).session
  assert.equal((await status('A')).role,'none')
  await run('A','link',{baby:'样本',confirm:true})
  await run('A','create',{name:'爸爸',confirm:true})
  await status('A')
  await assert.rejects(add('A','milk',100))
  await assert.rejects(run('A','share',{baby:'样本',confirm:true}))
  await run('A','share',{baby:'样本',guardian:true,confirm:true})
  await status('A')
  const join=code=>run('B','join',{code,name:'妈妈',confirm:true})
  const invite=async()=>(await run('A','invite')).code
  const expired=await invite()
  now+=900001
  await assert.rejects(join(expired))
  const revoked=await invite()
  await run('A','cancelInvite')
  await assert.rejects(join(revoked))
  const used=await invite()
  await join(used)
  assert.deepEqual(Object.keys(await status('B')).sort(),['role','scope'])
  await assert.rejects(pull('B'))
  await run('B','leave')
  await assert.rejects(join(used))
  await join(await invite())
  const b=(await status('A')).members.find(x=>x.role==='pending').id
  await add('A','diaper','便便')
  now+=60000
  await run('A','approve',{member:b})
  assert.equal((await status('B')).role,'offered')
  await assert.rejects(pull('B'))
  await run('B','acceptRange',{confirm:true})
  assert.equal((await status('B')).role,'viewer')
  assert.equal((await pull('B')).length,0)
  await assert.rejects(add('B','milk',120))
  await assert.rejects(run('C','pull',{scope:scopes.A}))
  const grant=role=>run('A','role',{member:b,role})
  await grant('writer')
  await status('B')
  const milk={kind:'add',opId:'milk-test',row:{ts:now,type:'milk',value:120,note:'private',photo:'x'}}
  const first=await send('A',milk)
  for(let i=0;i<10;i++)assert.deepEqual(await send('A',milk),first)
  await assert.rejects(send('A',{...milk,row:{...milk.row,value:99}}))
  assert.equal((await count('B')).milk,120)
  assert.ok(!JSON.stringify(await pull('B')).includes('private'))
  await add('B','diaper','混合')
  assert.equal((await pull('A')).find(x=>x.value==='混合').name,'妈妈')
  await assert.rejects(send('B',{kind:'undo',target:first.id,version:1}))
  const dup=await add('B','milk',120)
  assert.ok(dup.review)
  assert.equal((await count('A')).milk,120)
  await send('B',{kind:'same',target:dup.id,version:1})
  const second=await add('B','milk',120)
  await send('B',{kind:'distinct',target:second.id,version:1})
  assert.equal((await count('A')).milk,240)
  await send('B',{kind:'undo',target:second.id,version:2})
  await add('B','breast',12)
  await add('B','milk',null)
  const edit={kind:'edit',target:first.id,version:1,row:{type:'milk',value:110,ts:now}}
  await send('A',edit)
  assert.equal((await count('B')).milk,110)
  await send('A',{kind:'undo',target:first.id,version:2})
  await assert.rejects(send('A',edit))
  const total=await count('B')
  assert.deepEqual([total.milk,total.unknown,total.breast,total.diapers],[0,1,12,2]) // writer also sees the diaper recorded before joining
  now=L.start('2026-12-24')-600000
  const start={kind:'add',row:{type:'sleep',ts:now,end:null}}
  const timer=await send('A',start)
  await assert.rejects(send('B',start))
  now+=1500000
  const finish={kind:'finish',target:timer.id,version:1,end:now}
  await assert.rejects(send('B',finish),/重新登录/)
  for(const u of ['A','B'])tokens[u]=(await api(u,'login')).session
  await send('B',finish)
  await assert.rejects(send('A',finish))
  await assert.rejects(send('B',{kind:'add',row:{...start.row,end:now}}))
  const rows=await pull('B')
  assert.equal(rows.find(x=>x.id===timer.id).endedBy,'妈妈')
  assert.equal(L.view(rows,'2026-12-23',{}).today.sleep,10)
  assert.equal(L.view(rows,'2026-12-24',{}).today.sleep,15)
  const memory=new Map()
  global.wx={getStorageSync:k=>structuredClone(memory.get(k)),setStorageSync:(k,v)=>memory.set(k,structuredClone(v))}
  const q=L.open(scopes.B)
  q.add([80,90,100].map(value=>({kind:'add',row:{type:'milk',value,ts:now}})))
  assert.equal(L.open(scopes.B).read().items.length,3)
  assert.equal(L.open(scopes.A).read().items.length,0)
  let lost=true
  auth.request=async(cmd,args)=>{
    const r=await run('B',cmd,args)
    if(cmd==='record'&&lost){lost=false;throw Error('lost reply')}
    return r
  }
  const state={rows:new Map(),cursor:0}
  q.pause(now)
  await L.sync(state,()=>true)
  assert.equal(q.read().items.length,3)
  q.pause(0)
  await L.sync(state,()=>true)
  assert.equal(q.read().items.length,3)
  await L.sync(state,()=>true)
  assert.equal(q.read().items.length,0)
  assert.equal((await count('B')).milk,270)
  await grant('viewer')
  await assert.rejects(add('B','milk',300))
  await assert.rejects(L.sync(state,()=>true))
  await grant('writer')
  await assert.rejects(add('B','milk',300))
  await status('B')
  await run('A','offer',{member:b})
  await run('B','decline')
  await run('A','offer',{member:b})
  await run('B','accept')
  assert.equal((await status('B')).role,'owner')
  await run('B','remove',{member:(await status('A')).member})
  await assert.rejects(pull('A'))
  await run('B','stop',{confirm:true})
  await status('B')
  await assert.rejects(pull('B'))
  await run('B','dissolve',{confirm:true})
  assert.equal((await status('B')).role,'none')
  assert.ok((await api('B','read')).profile)
  const old=(action,fields={})=>handle(tx,'C',{action,...fields},now)
  await old('create',{name:'旧记录人'})
  const {epoch}=await old('enable')
  await assert.rejects(status('C'),/重新登录/)
  tokens.C=(await api('C','login')).session
  const legacy=await status('C')
  assert.equal(legacy.legacyRole,'owner')
  assert.equal(legacy.epoch,epoch)
  const query={epoch,day:L.start('2026-12-23'),command:'history'}
  const history=await api('C','legacy',query)
  assert.equal(history.canPublish,false)
  await assert.rejects(api('C','legacy',{...query,command:'publishDay'}))
  await assert.rejects(api('B','legacy',query))
  await assert.rejects(run('C','create',{name:'重复',confirm:true}))
  console.log('Shared ledger: accounts, invitation, scopes, privacy, edits, retries, handoff, transfer OK')
}
test().catch(e=>{console.error(e);process.exitCode=1})
