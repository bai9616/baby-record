const assert=require('node:assert/strict')
const {recent,fmt}=require('../miniprogram/utils/recordDisplay')
const {graph}=require('../miniprogram/utils/detailPeriod')
const {mutate}=require('../cloudfunctions/tinyFamily/sharedRows')
const L=require('../miniprogram/utils/sharedLedger')
const now=Date.parse('2027-01-01T16:09:00+08:00')
const rows=[{author:'other',type:'milk',ts:now-1000,value:140},{author:'owner',type:'milk',ts:now-272*60000-1000,value:120},{type:'milk',ts:now,value:90,review:true},{type:'sleep',ts:now-35*60000,end:now}]
const r=recent(rows,now,L.dateTime,L.describe)
assert.equal(r.lastFeedMl,140)
assert.equal(r.feedGap,'4小时32分')
assert.deepEqual([59,60,61,110,120].map(fmt),['59分钟','1小时','1小时1分','1小时50分','2小时'])
const v=L.view(rows,'2027-01-01',{})
assert.equal(v.today.sleep,35)
assert.equal(v.today.milk,260)
const points=graph([{ts:now,ml:90},{ts:now,ml:20,kind:'喝水'}],'feed')
assert.equal(points.hours.length,24)
assert.equal(points.bars[0].value,90)
async function undo(){
  const state=new Map(),tx={get:async k=>state.get(k),set:async(k,v)=>state.set(k,v)}
  const g={id:'test',rows:[],seq:0},m={name:'sample',role:'owner',from:0,id:'owner'}
  const a=await mutate(tx,g,m,{opId:'sample_01',kind:'add',row:{ts:now,type:'milk',value:140}},now)
  const d=await mutate(tx,g,m,{opId:'sample_02',kind:'undo',target:a.id,version:a.version},now)
  const restore={opId:'sample_03',kind:'restore',target:a.id,version:d.version}
  await assert.rejects(mutate(tx,g,{...m,id:'other'},{...restore,confirmOther:true},now))
  await assert.rejects(mutate(tx,g,m,restore,now+61000))
  await mutate(tx,g,m,restore,now+5000)
  await mutate(tx,g,m,restore,now+5001)
  assert.equal(g.rows.length,1)
  assert.equal(g.rows[0].deleted,false)
  console.log('PASS family restore, recap, 35 min sleep, interval, chart, repeat amount')
}
undo().catch(err=>{console.error(err);process.exitCode=1})
