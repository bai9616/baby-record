const assert=require('node:assert/strict')
const fs=require('node:fs')
const {createRequire}=require('node:module')
const file=require.resolve('../cloudfunctions/tinyFamily/index')
const local=createRequire(file)
const docs=new Map()
let malformed=false
const sdk={
  init(){},
  getWXContext:()=>({APPID:'sample',OPENID:'fiction'}),
  database:()=>({runTransaction:fn=>fn({collection:()=>({doc:k=>({
    get:async()=>malformed?{}:{data:docs.get(k)??null},
    set:async({data})=>docs.set(k,data),
    remove:async()=>docs.delete(k)
  })})})})
}
const api={},env={TINYJAR_APPID:'sample'}
require('node:vm').runInNewContext(fs.readFileSync(file,'utf8'),{
  exports:api,require:k=>k==='wx-server-sdk'?sdk:local(k),process:{env}
})
async function test(){
  const register={action:'account',op:'register',confirm:true}
  assert.ok((await api.main(register)).error)
  env.TINYJAR_ACCOUNT_TEST='1'
  assert.ok((await api.main({action:'create',name:'fiction'})).error)
  malformed=true
  assert.ok((await api.main(register)).error)
  assert.equal(docs.size,0)
  malformed=false
  const a=await api.main(register)
  assert.ok(a.session)
  assert.equal((await api.main({...register,OPENID:'fake',op:'login'})).profile.number,a.profile.number)
  const mode=require('../miniprogram/utils/accountMode')
  mode.enabled=true
  const data=new Map()
  let attempted=0
  global.wx={
    getFileSystemManager:()=>({}),
    getStorageSync:k=>structuredClone(data.get(k)),
    setStorageSync:(k,v)=>data.set(k,structuredClone(v)),
    cloud:{init(){attempted++}}
  }
  const store=require('../miniprogram/utils/store')
  data.set('tinyjar-sharing-source-v1','a'.repeat(32))
  const db=store.load()
  db.records.push({type:'feed',id:'fake',ts:1700000000000,ml:120,extra:true})
  db.unknown={original:true}
  store.save(db)
  const before=structuredClone(data)
  await api.main({...register,op:'logout',session:a.session})
  assert.deepEqual(data,before)
  assert.deepEqual(store.load().records,db.records)
  assert.deepEqual(store.load().unknown,db.unknown)
  assert.equal(attempted,0)
  console.log('Account gates and local storage smoke OK')
}
test().catch(e=>{console.error(e);process.exitCode=1})
