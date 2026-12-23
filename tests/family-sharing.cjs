const assert=require('node:assert/strict')
const {handle}=require('../cloudfunctions/tinyFamily/core')
const F=require('../miniprogram/utils/familySync')
const mem=new Map(),store=new Map(),requests=[]
const tx={get:k=>structuredClone(mem.get(k)),set:(k,v)=>mem.set(k,structuredClone(v)),remove:k=>mem.delete(k)}
const midnight=Date.parse('2026-12-23T00:00:00+08:00')
let now=midnight+3600000,user='a'
const call=(u,action,extra={})=>handle(tx,u,{action,...extra},now)
global.wx={env:{USER_DATA_PATH:'/fixture'},getFileSystemManager:()=>({}),
 getStorageSync:k=>structuredClone(store.get(k)),setStorageSync:(k,v)=>store.set(k,structuredClone(v)),
 cloud:{init(){},async callFunction({data}){requests.push(data);return {result:await handle(tx,user,data,now)}}}}
const data={baby:{name:'PRIVATE'},sleepingStart:now-3000,records:[
 {type:'feed',kind:'奶粉',ts:now-5000,ml:110,note:'PRIVATE',photoPath:'PRIVATE'},
 {type:'diaper',kind:'尿+便',ts:now-4000,gps:'PRIVATE'},
 {type:'sleep',ts:now-600000,minutes:8},
 {type:'feed',kind:'母乳',ts:now-2000,minutes:7},
 {type:'feed',kind:'奶粉',ts:midnight-1,ml:999},
 {type:'exam',ts:now,text:'PRIVATE'}]}
store.set('baby-record-v1',structuredClone(data))
;(async()=>{
 await call('a','create',{name:'甲'})
 const {code}=await call('a','invite',{role:'viewer'})
 const pending=await call('b','join',{name:'乙',code})
 assert.equal(pending.approved,false)
 const first=await call('a','enable')
 store.set(F.KEY,first.token)
 let s=await F.refresh()
 assert.deepEqual(s.daily.rows,[])
 assert.equal(s.daily.sleeping,null)
 await call('a','disable')
 const {token}=await call('a','enable',{includeToday:true})
 store.set(F.KEY,token)
 s=await F.refresh()
 assert.equal(s.daily.rows.length,4)
 assert.equal(s.daily.sleeping,now-3000)
 assert.equal(s.daily.rows[1].kind,'混合')
 assert(!JSON.stringify(requests).includes('PRIVATE'))
 assert.equal((await call('b','status')).daily,null)
 const id=s.members.find(m=>m.name==='乙').id
 await assert.rejects(call('b','approve',{id}))
 await call('a','approve',{id})
 assert.deepEqual((await call('b','status')).daily,s.daily)
 const payload=requests.at(-1)
 await assert.rejects(handle(tx,'b',payload,now))
 await assert.rejects(handle(tx,'a',payload,now))
 await assert.rejects(call('a','sync',{token,version:s.version,from:midnight,daily:{rows:[{type:'exam',ts:now}]}}))
 user='b'
 const count=requests.length
 await F.refresh()
 assert.equal(requests.length,count+1)
 await call('a','revoke',{id})
 assert.deepEqual(await call('b','status'),{role:''})
 now+=86400000
 assert.equal((await call('a','status')).daily,null)
 await call('a','disable')
 await assert.rejects(handle(tx,'a',payload,now))
 assert.deepEqual(store.get('baby-record-v1'),data)
 console.log('family sharing two identities, consent, day boundary, stale writes, revoke OK')
})().catch(e=>{console.error(e);process.exitCode=1})
