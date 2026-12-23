const assert=require('node:assert/strict')
const {handle}=require('../cloudfunctions/tinyFamily/core')
const m=new Map()
const tx={get:k=>structuredClone(m.get(k)),set:(k,v)=>m.set(k,structuredClone(v)),remove:k=>m.delete(k)}
let now=Date.parse('2026-12-23T23:50:00+08:00')
const call=(u,action,p={})=>handle(tx,u,{action,...p},now)
;(async()=>{
 await call('a','create',{name:'甲'})
 const a=await call('a','enable')
 const {code}=await call('a','invite',{role:'viewer'})
 const {member,epoch}=await call('b','join',{code,name:'乙'})
 await call('a','approve',{id:member})
 const start={version:0,epoch,member:a.member}
 await call('a','startSleep',start)
 await assert.rejects(call('a','startSleep',start))
 now+=25*60000
 const end={version:1,epoch,member}
 await assert.rejects(call('b','endSleep',end))
 await call('a','grant',{id:member,write:true})
 const result=await call('b','endSleep',end)
 assert.equal(result.timer,false)
 assert.equal(result.daily.rows[0].minutes,15)
 await assert.rejects(call('b','endSleep',end))
 const old=await call('a','history',{epoch,day:Date.parse('2026-12-23T00:00:00+08:00')})
 assert.equal(old.daily.rows[0].minutes,10)
 assert.equal((await call('a','archive',{token:a.token})).days.length,2)
 console.log('handover OK')
})().catch(e=>{console.error(e);process.exitCode=1})
