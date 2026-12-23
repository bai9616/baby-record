const assert=require('node:assert/strict')
const fs=require('node:fs')
const {handle}=require('../cloudfunctions/tinyFamily/core')
const mem=new Map()
let uid='owner'
const cloud={
 init(){},getWXContext:()=>({OPENID:uid,APPID:require('../project.config.json').appid}),
 database:()=>({runTransaction:fn=>fn({collection:name=>{
   assert.equal(name,'tinyjar_private')
   return {doc:k=>({
    get:async()=>({data:structuredClone(mem.get(k))}),
    set:async({data})=>mem.set(k,structuredClone(data)),remove:async()=>mem.delete(k)
   })}
 }})})
}
const api={}
require('node:vm').runInNewContext(fs.readFileSync(__dirname+'/../cloudfunctions/tinyFamily/index.js','utf8'),{
 exports:api,require:k=>k==='stream/web'?require(k):k==='wx-server-sdk'?cloud:{handle},process:{env:{}}
})
;(async()=>{
 const identity=cloud.getWXContext
 cloud.getWXContext=()=>({OPENID:uid,APPID:'wrong'})
 assert.ok((await api.main({action:'create',name:'wrong'})).error)
 assert.equal(mem.size,0)
 cloud.getWXContext=identity
 const owner=await api.main({action:'create',name:'甲'})
 assert.equal(owner.role,'admin')
 const group=[...mem.values()].find(v=>v.members)
 group.notes.push({text:'private'})
 for(const action of ['note','withdraw','invite'])assert.ok((await api.main({action,role:'writer'})).error)
 const {code}=await api.main({action:'invite',role:'viewer'})
 uid='viewer'
 const pending=await api.main({action:'join',name:'乙',code})
 assert.equal(pending.approved,false)
 assert.equal(pending.daily,null)
 assert(!('notes' in pending))
 assert.equal([...mem.values()].find(v=>v.members).notes[0].text,'private')
 assert.ok((await api.main({action:'enable',role:'admin'})).error)
 const saved=[...mem.values()].find(v=>v.members)
 saved._openid='client'
 assert.ok((await api.main({action:'status'})).error)
 console.log('family entrypoint scope OK')
})().catch(e=>{console.error(e);process.exitCode=1})
