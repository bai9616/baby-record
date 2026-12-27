// Exercise the actual cloud function entry and commit/rollback via a local SDK adapter.
const assert=require('node:assert/strict')
const fs=require('node:fs'),vm=require('node:vm')
const file=require.resolve((process.env.TJ_DUAL_ROOT||__dirname+'/..')+'/cloudfunctions/tinyFamily/index')
const local=require('node:module').createRequire(file)
const {handle}=local('./core')
const original=process.env.TJ_OLD_FUNCTION?require(process.env.TJ_OLD_FUNCTION+'/core').handle:handle
let upgraded=false
const {dayStart}=require('../cloudfunctions/tinyFamily/daily')
let state=new Map(),caller='a',fail=false
const now=Date.now()-5000,day=dayStart(now)
const env={TINYJAR_APPID:'fixture',TINYJAR_ACCOUNT_TEST:'1'}
const sdk={
  init(){},getWXContext:()=>({APPID:'fixture',OPENID:caller}),
  database:()=>({async runTransaction(fn){
    const staged=structuredClone(state)
    const result=await fn({collection:()=>({doc:k=>({
      get:async()=>({data:staged.get(k)??null}),
      set:async({data})=>{if(fail&&k.startsWith('house:'))throw Error('interrupt');staged.set(k,structuredClone(data))},
      remove:async()=>staged.delete(k)
    })})})
    state=staged
    return result
  }})
}
const api={}
vm.runInNewContext(fs.readFileSync(file,'utf8'),{exports:api,require:k=>k==='wx-server-sdk'?sdk:local(k),process:{env}})
const sessions={}
async function run(user,command,args={},op='household'){
  caller=user
  const result=await api.main({action:'account',op,session:sessions[user],command,...args})
  if(result.error)throw Error(result.error)
  return result
}
function old(u,action,fields={}){
  const tx={get:async k=>structuredClone(state.get(k)??null),set:async(k,v)=>state.set(k,structuredClone(v)),remove:async k=>state.delete(k)}
  return (upgraded?handle:original)(tx,'fixture:'+u,{action,...fields},now)
}
async function test(){
  await old('a','create',{name:'甲'})
  const {epoch,token}=await old('a','enable',{includeToday:true})
  const {code}=await old('a','invite',{role:'viewer'})
  const {member}=await old('b','join',{code,name:'乙'})
  upgraded=true
  for(const u of ['a','b','c'])sessions[u]=(await run(u,'',{confirm:true},'register')).session
  assert.ok((await run('a','status')).blocked)
  await old('a','approve',{id:member})
  await old('a','grant',{id:member,write:true})
  // Simulate enabling both protocols while the old family still has active members.
  env.TINYJAR_ACCOUNT_TEST='0'
  env.TINYJAR_FAMILY_MODE='dual'
  caller='a'
  assert.equal((await api.main({action:'status',token})).role,'admin')
  assert.ok((await api.main({action:'invite',role:'writer'})).error)
  caller='c'
  assert.ok(!(await api.main({action:'status'})).daily)
  const preview=(await run('a','status')).preview
  const opts={confirm:true,guardian:true,checked:true,baby:'样本',token,preview}
  await assert.rejects(run('a','migrate',opts))
  await old('a','sync',{token,version:0,from:day,daily:{rows:[{type:'feed',kind:'奶粉',ml:120,ts:now-2000,note:'private'}]}})
  await assert.rejects(run('a','migrate',opts))
  const stable=(await run('a','status')).preview
  caller='a'
  const current=await api.main({action:'status',token})
  assert.ok(!current.error)
  const sync=await api.main({action:'sync',token,version:current.version,from:current.from,
    daily:{rows:[{type:'feed',kind:'奶粉',ml:120,ts:now-2000}]}})
  assert.ok(!sync.error)
  assert.equal((await run('a','status')).preview,stable)
  await old('b','record',{epoch,member,request:'sample-01',row:{type:'diaper',kind:'混合',ts:now-1000}})
  const previous=day-86400000
  await old('a','publishDay',{day:previous,epoch,rev:0,token,confirm:true,daily:{rows:[{type:'feed',kind:'奶粉',ts:previous,ml:90}]}})
  opts.preview=(await run('a','status')).preview
  await run('b','consent',{preview:opts.preview,confirm:true,checked:true})
  await assert.rejects(run('a','migrate',{...opts,token:'wrong'}))
  const key=[...state.keys()].find(k=>k.startsWith('consent:')).replace('consent:','old-copy:')
  state.set(key,{protected:true})
  await assert.rejects(run('a','migrate',opts))
  assert.deepEqual(state.get(key),{protected:true})
  state.delete(key)
  const before=structuredClone(state)
  fail=true
  await assert.rejects(run('a','migrate',opts))
  assert.deepEqual(state,before)
  fail=false
  await run('a','migrate',opts)
  caller='a'
  assert.ok((await api.main({action:'sync',token})).error)
  assert.ok((await api.main({action:'create',name:'再次创建'})).error)
  assert.deepEqual(state.get(key),before.get('g'+key.slice('old-copy:'.length)))
  const legacyDevice=require('../miniprogram/utils/familySync')
  const localData=new Map([[legacyDevice.KEY,token]])
  global.wx={getStorageSync:k=>localData.get(k),setStorageSync:(k,v)=>localData.set(k,v)}
  await legacyDevice.verifyRetired({request:(cmd,args)=>run('b',cmd,args)})
  assert.equal(legacyDevice.local(),token)
  await legacyDevice.verifyRetired({request:(cmd,args)=>run('a',cmd,args)})
  assert.equal(legacyDevice.local(),'')
  assert.equal(localData.get(legacyDevice.KEY),token)
  await assert.rejects(old('a','sync',{token}))
  await assert.rejects(old('b','status'))
  const a=await run('a','status'),b=await run('b','status')
  assert.equal(b.role,'writer')
  assert.equal(b.archive,epoch)
  assert.equal((await run('a','pull',{scope:a.scope})).rows.length,0)
  const legacy=(u,d)=>run(u,'history',{epoch,day:d},'legacy')
  const archive=await legacy('b',day)
  assert.equal(archive.daily.rows.length,2)
  assert.ok(!JSON.stringify(archive).includes('private'))
  assert.equal((await legacy('b',previous)).daily.rows[0].ml,90)
  await assert.rejects(legacy('c',day))
  await run('a','withdrawDay',{epoch,day:previous,rev:1},'legacy')
  assert.equal((await legacy('b',previous)).published,false)
  await run('b','record',{scope:b.scope,kind:'add',opId:'fresh-001',row:{type:'milk',value:110,ts:Date.now()}})
  assert.equal((await run('a','pull',{scope:a.scope})).rows[0].value,110)
  await run('a','remove',{member:b.member,scope:a.scope})
  await assert.rejects(legacy('b',day))
  assert.equal([...state.keys()].filter(k=>k.startsWith('house:')).length,1)
  assert.equal([...state.keys()].filter(k=>k.startsWith('old-copy:')).length,1)
  console.log('Cloud entry simulation: 1.0.4 projected, historical and shared records, rollback, cutoff and revocation OK')
}
test().catch(err=>{console.error(err);process.exitCode=1})
