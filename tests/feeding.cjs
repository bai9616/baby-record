global.wx={getFileSystemManager:()=>({}),env:{USER_DATA_PATH:'/test'}}
const assert=require('node:assert/strict')
const F=require('../miniprogram/utils/feeding')
const B=require('../miniprogram/utils/backup')
const L=require('../miniprogram/utils/sharedLedger')
const S=require('../miniprogram/utils/store')
const db={records:[],baby:{birth:'2026-01-01'},vaccinePlan:{province:'陕西'}}
const id='local', start=Date.parse('2026-01-01T23:55:00+08:00')
const view=()=>F.view(db,id)
assert.equal(view().status,'unset')
F.configure(db,id,'born',null)
assert.equal(view().status,'skipped')
F.configure(db,id,'born','breast')
F.configure(db,id,'born','mixed')
assert.equal(F.view(db,id,'preg').status,'unset')
assert.equal(db.vaccinePlan.province,'陕西')
F.tick(db,id,'start','L',start)
assert.throws(()=>F.tick(db,id,'start','R',start))
F.tick(db,id,'pause',null,start+480000)
assert.equal(F.view(db,'second').timer,null)
F.tick(db,'second','start','R',start)
const restored=JSON.parse(JSON.stringify(db))
F.tick(restored,id,'resume',null,start+600000)
F.tick(restored,id,'switch','R',start+600000)
assert.throws(()=>F.tick(restored,id,'finish',null,start))
F.tick(restored,id,'finish',null,start+960000)
const e={id:'one',useTimer:true,items:[{method:'formula',ml:60}]}
F.commit(restored,id,e)
assert.throws(()=>F.commit(restored,id,e))
assert.equal(F.view(restored,id).lastSide,'R')
const bottle={id:'two',ts:start+970000,items:[{method:'bottle',ml:90}]}
F.commit(restored,id,bottle)
assert.throws(()=>F.commit(restored,id,bottle))
F.configure(restored,id,'born','formula')
assert.deepEqual(F.view(restored,id).amounts,{bottle:90,formula:60})
const expected={count:2,leftMs:480000,rightMs:360000,minutes:14,ml:150}
assert.deepEqual(F.summary(restored.records),expected)
assert.equal(restored.records[0].ts,start)
assert.deepEqual(F.summary(B.validateBackup(restored).db.records),expected)
assert.throws(()=>B.validateBackup({...restored,feedingV1:null}))
const rows=restored.records.map(r=>({...r,type:'feeding'}))
const stats=L.summary(rows,start,start+980000)
assert.deepEqual([stats.feeds,stats.breast,stats.milk],[2,14,150])
F.commit(restored,id,{...bottle,edit:true,items:[{method:'bottle',ml:100}]})
assert.equal(F.summary(restored.records).ml,160)
restored.records.pop()
assert.equal(F.summary(restored.records).ml,60)
const old={records:[{type:'feed',ts:start,id:'old',ml:150}]}
assert.equal(F.view(old,id).mode,'formula')
assert.equal(old.records[0].kind,undefined)
assert.equal(F.view(old,id).amounts.formula,150)
const H=require('../miniprogram/utils/feedingPage')
const page={data:{sharedMode:true},setData(x){Object.assign(this.data,x)}}
H.handle.call(page,{detail:{action:'save',id:'blocked',items:e.items}})
assert(page.data.feedingError)
assert.equal(old.records.length,1)
assert.equal(F.summary([{type:'feed',kind:'母乳',minutes:5,ml:100}]).ml,null)
assert.equal(F.summary([{type:'pump',ml:120}]).count,0)
const store={}
global.wx={getStorageSync:k=>store[k],setStorageSync:(k,v)=>{store[k]=structuredClone(v)}}
const active=S.load()
F.tick(active,id,'start','L',start)
F.tick(active,id,'finish',null,start+60000)
S.save(active)
const draft=S.load()
F.commit(draft,id,e)
const write=wx.setStorageSync
wx.setStorageSync=()=>{throw Error('disk full')}
assert.throws(()=>S.save(draft))
assert.equal(F.view(S.load(),id).timer.phase,'finished')
wx.setStorageSync=write
S.save(draft)
assert.equal(S.load().records.length,1)
console.log('feeding #5 OK')
const X=require('../miniprogram/utils/r045')
const detail=X.categoryDetail(restored.records,'feed',start,start+1000000)
assert.equal(detail.stats.ml,60)
assert.equal(detail.stats.breastMin,14)
const {mutate}=require('../cloudfunctions/tinyFamily/sharedRows')
async function family(){
  const receipts=new Map()
  const tx={get:k=>receipts.get(k),set:(k,v)=>receipts.set(k,v)}
  const g={id:'fiction',rows:[],seq:0}
  const m={id:'sample',name:'Tester',role:'writer',from:start}
  const row={type:'feeding',ts:start,items:[{method:'bottle',ml:90,note:'private'}],note:'private'}
  const add={opId:'fiction_001',kind:'add',row}
  const run=(event,member=m)=>mutate(tx,g,member,event,start+1000000)
  await assert.rejects(run(add,{...m,role:'viewer'}))
  await assert.rejects(run(add,{...m,from:start+1}))
  await assert.rejects(run({...add,row:{...row,items:[{method:'bottle',ml:-1}]}}))
  const receipt=await run(add)
  assert.deepEqual(await run(add),receipt)
  assert.equal(g.rows.length,1)
  assert(!JSON.stringify(g.rows).includes('private'))
  const edit={opId:'fiction_002',kind:'edit',target:receipt.id,version:1,row:{...row,items:e.items}}
  await run(edit)
  await assert.rejects(run({...edit,opId:'fiction_003'}))
  assert.equal(L.summary(g.rows,start,start+1).milk,60)
  await run({opId:'fiction_004',kind:'undo',target:receipt.id,version:2})
  assert.equal(L.summary(g.rows,start,start+1).feeds,0)
  console.log('family permissions, receipt, conflict, undo OK')
}
family().catch(err=>{console.error(err);process.exitCode=1})
