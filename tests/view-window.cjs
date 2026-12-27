const assert=require('node:assert/strict')
const household=require('../cloudfunctions/tinyFamily/household')
const db=new Map()
const tx={get:async k=>structuredClone(db.get(k)??null),set:async(k,v)=>db.set(k,structuredClone(v)),remove:async k=>db.delete(k)}
const day=s=>Date.parse(s+'T00:00:00+08:00')
let now=day('2026-11-30')
const call=(u,command,args={})=>household(tx,u,u,{command,confirm:true,...args},now)
const run=async(u,command,args)=>call(u,command,{scope:(await call(u,'status')).scope,...args})
const a=(c,e)=>run('A',c,e)
const range={startDay:'2026-12-01',endDay:'2026-12-30'}
async function expectVisible(ids){
 assert.deepEqual((await run('B','pull')).rows.map(r=>r.value),ids)
 assert.deepEqual((await run('B','moments')).posts.map(p=>Number(p.text)).reverse(),ids)
}
async function test(){
 await a('create',{name:'A',startSharing:true,guardian:true,baby:'Lab'})
 let i=0
 for(now of [day(range.startDay)-1,day(range.startDay),day('2026-12-31')-1,day('2026-12-31')]){
   i++
   await a('record',{kind:'add',opId:'view-row-'+i,row:{ts:now,type:'milk',value:i}})
   await a('postMoment',{opId:'view-post-'+i,text:String(i)})
 }
 for(const endDay of ['2026-11-30','2026-02-30',null,'2026-13-01'])await assert.rejects(a('invite',{preset:'viewer',...range,endDay}))
 const {code}=await a('invite',{preset:'viewer',...range})
 assert.deepEqual(await call('B','inspectInvite',{code}),{preset:'viewer',relation:'',...range})
 await call('B','join',{name:'B',code,acceptPreset:'viewer',startDay:'1900-01-01',endDay:''})
 const member=(await a('status')).members[1].id
 await a('approve',{member,preset:'viewer'})
 await expectVisible([2,3])
 const old=(await call('B','status')).scope
 await a('role',{member,role:'viewer',...range,endDay:''})
 await assert.rejects(call('B','pull',{scope:old}))
 await assert.rejects(call('B','moments',{scope:old}))
 await expectVisible([2,3,4])
 for(const role of ['writer','admin']){
   await a('role',{member,role})
   await expectVisible([1,2,3,4])
 }
 await a('role',{member,role:'viewer',...range})
 await expectVisible([2,3])
 await assert.rejects(a('record',{kind:'edit',opId:'view-boundary',target:(await a('pull')).rows[1].id,version:1,row:{type:'milk',value:50,ts:day('2026-12-31')}}))
 console.log('PASS Beijing inclusive, unbounded, history, forged range, scope rotation, edits')
}
test().catch(e=>{console.error(e);process.exitCode=1})
