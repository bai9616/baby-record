const assert=require('node:assert/strict')
const {handle}=require('../cloudfunctions/tinyFamily/core')
const H=require('../miniprogram/utils/history')
const store=new Map()
const tx={get:k=>structuredClone(store.get(k)),set:(k,v)=>store.set(k,structuredClone(v)),remove:k=>store.delete(k)}
const day=Date.parse('2026-12-22T00:00:00+08:00')
let now=day+H.DAY+3600000
const call=(u,action,p={})=>handle(tx,u,{action,...p},now)
;(async()=>{
 const data={records:[{type:'sleep',startTs:day-60000,endTs:day+300000,ts:day-60000},
 {type:'diaper',ts:day+100,kind:'尿',note:'PRIVATE'},{type:'feed',ts:day+H.DAY,kind:'奶粉',ml:123},{type:'note',text:'PRIVATE',ts:day}]}
 const daily=H.project(data,day)
 assert.equal(daily.rows.length,2)
 assert.equal(daily.rows[1].minutes,5)
 assert(!JSON.stringify(daily).includes('PRIVATE'))
 await call('a','create',{name:'甲'})
 const {epoch,token}=await call('a','enable')
 const {code}=await call('a','invite',{role:'viewer'})
 const {member}=await call('b','join',{name:'乙',code})
 const query={day,epoch}
 await assert.rejects(call('b','history',query))
 await call('a','approve',{id:member})
 assert.equal((await call('b','history',query)).daily,null)
 const post={...query,token,confirm:true,daily,rev:0}
 await assert.rejects(call('b','publishDay',post))
 await assert.rejects(call('a','publishDay',{...post,confirm:false}))
 await assert.rejects(call('a','publishDay',{...post,day:day-H.DAY}))
 await call('a','publishDay',post)
 await assert.rejects(call('a','publishDay',post))
 assert.equal((await call('b','history',query)).daily.rows.length,2)
 await call('a','withdrawDay',{...query,rev:1})
 assert.equal((await call('b','history',query)).daily,null)
 await call('a','disable')
 await call('a','enable')
 await assert.rejects(call('b','history',query))
 console.log('history OK')
})().catch(e=>{console.error(e);process.exitCode=1})
