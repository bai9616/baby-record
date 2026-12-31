const assert=require('node:assert/strict')
Object.assign(require('../miniprogram/utils/accountMode'),{enabled:true,gate:true,env:'mock'})
const auth=require('../miniprogram/utils/session')
const resume=require('../miniprogram/utils/resumeFamily')
const album=require('../miniprogram/pages/journey/album')
const saved={token:'a'.repeat(32)}
const page={data:{},setData(v){Object.assign(this.data,v)},invalidateImport(){},draw(){}}
const tick=()=>new Promise(resolve=>setImmediate(resolve))
const calls=[],finish={}
global.wx={
  getStorageSync:k=>k==='tinyjar-session-v2'?saved:'',
  cloud:{init(){},callFunction({data}){
    const op=data.command||data.op
    calls.push(op)
    return new Promise(resolve=>{finish[op]=result=>resolve({result})})
  }}
}
async function test(){
  const status={member:true,baby:'test',scope:'test',seq:1}
  const profile={number:'c'.repeat(32)}
  const stale=resume(page,()=>assert.fail('stale login'))
  assert.deepEqual(calls,['read','status'])
  saved.token='b'.repeat(32)
  finish.read({profile})
  finish.status(status)
  await stale
  assert.ok(!auth.token())
  calls.length=0
  const opening=resume(page,me=>album.show(page,me))
  finish.status(status)
  await tick()
  assert.ok(!auth.token())
  finish.read({profile})
  await opening
  await tick()
  assert.deepEqual(calls,['read','status','pull','moments'])
  finish.pull({rows:[],cursor:1})
  finish.moments({posts:[],page:0,write:true})
  await tick()
  assert.equal(page.data.albumWrite,true)
  const retry=album.refresh(page)
  assert.equal(calls.at(-1),'status')
  finish.status({...status,seq:2})
  await tick()
  finish.moments({error:'offline'})
  finish.pull({rows:[{id:1}],cursor:2})
  await retry
  assert.equal(page.data.albumWrite,false)
  assert.deepEqual(page.albumState.care,[])
  assert.equal(page.data.albumError,'offline')
  console.log('PASS startup: concurrent reads, single status, account switch, refresh and failure')
}
test().finally(()=>album.hide(page))
