const assert=require('node:assert/strict')
const {handle}=require('../cloudfunctions/tinyFamily/core')
const db=new Map(),local=new Map()
const tx={get:async k=>structuredClone(db.get(k)??null),set:async(k,v)=>db.set(k,structuredClone(v)),remove:async k=>db.delete(k)}
let who='a',lost=false,confirm=true
global.wx={
  getStorageSync:k=>structuredClone(local.get(k)),setStorageSync:(k,v)=>local.set(k,structuredClone(v)),
  getStorageInfoSync:()=>({keys:[...local.keys()]}),removeStorageSync:k=>local.delete(k),
  showModal:o=>o.success({confirm}),cloud:{init(){},async callFunction({data}){
    let result
    try{result=await handle(tx,who,data)}catch(e){return {result:{error:e.userMessage}}}
    if(lost&&data.op==='close')throw Error('timeout')
    return {result}
  }}
}
const mode=require('../miniprogram/utils/accountMode')
Object.assign(mode,{enabled:true,env:'fixture'})
const auth=require('../miniprogram/utils/session')
const ledger=require('../miniprogram/utils/sharedLedger')
const make=()=>{
 const template=require('../miniprogram/pages/me/accountPage')
 return {...template,data:structuredClone(template.data),setData(d){Object.assign(this.data,d)}}
}
const wait=()=>new Promise(r=>setImmediate(r))
async function run(){
  const a=make()
  a.onShow()
  assert.equal(a.data.rememberLogin,false)
  a.chooseRemember({detail:{value:true}})
  await a.run('register',{confirm:true})
  const number=a.data.profile.number
  ledger.open('sample').add([{kind:'add',row:{type:'milk',ts:1,value:120}}])
  auth.set(null)
  const restart=make()
  restart.onShow()
  await wait()
  assert.equal(restart.data.profile.number,number)
  restart.close()
  assert.match(restart.data.error,/待传/)
  restart.logout()
  assert.equal(auth.stored(),null)
  who='b'
  const b=make()
  b.onShow()
  assert.equal(b.data.profile,null)
  await b.run('register',{confirm:true})
  assert.equal(auth.stored(),null)
  assert.equal(ledger.open('sample').read().items.length,0)
  confirm=false
  b.close()
  assert.ok(b.data.profile)
  confirm=true
  lost=true
  b.close()
  await wait()
  assert.equal(b.data.checking,true)
  auth.set(null)
  const again=make()
  again.onShow()
  await wait()
  assert.match(again.data.error,/已注销/)
  assert.equal(auth.stored(),null)
  who='a'
  await again.run('login')
  assert.equal(again.data.profile.number,number)
  assert.equal(ledger.open('sample').read().items.length,1)
  again.currentScope='rejoined'
  again.refreshPendingCount()
  assert.equal(again.data.pendingCount,1)
  again.security()
  assert.match(again.data.pending[0].text,/旧授权/)
  confirm=false
  again.discardPending({currentTarget:{dataset:{index:0}}})
  assert.equal(ledger.open('sample').read().items.length,1)
  confirm=true
  assert.equal(again.data.pending.length,1)
  again.discardPending({currentTarget:{dataset:{index:0}}})
  assert.equal(again.data.pending.length,0)
  assert.equal(ledger.open('sample').read().items.length,0)
  assert.equal(again.data.pendingCount,0)
  const key=ledger.prefix()+'sample',queue=ledger.open('sample')
  wx.setStorageSync(key,{items:[null,{opId:'broken_02',kind:'add',row:{}}]})
  wx.setStorageSync(ledger.prefix()+'other',{items:'broken'})
  queue.add([{kind:'add',row:{type:'milk',value:120,ts:Date.now()}}])
  again.refreshPendingCount()
  assert.equal(again.data.pendingCount,4)
  again.security()
  assert.equal(again.data.pending.length,4)
  assert.equal(again.data.pending.filter(x=>x.blocked).length,1)
  const stale=queue.inspect().isolated[1]
  again.discardPending({currentTarget:{dataset:{index:again.data.pending.findIndex(x=>x.text.includes('已隔离'))}}})
  assert.throws(()=>queue.discardIsolated(stale))
  assert.equal(queue.inspect().isolated.length,1)
  assert.equal(queue.read().items.length,1)
  console.log('Device session, logout, isolated pending records and lost closure receipt OK')
}
run().catch(e=>{console.error(e);process.exitCode=1})
