const assert=require('node:assert/strict')
const fs=require('node:fs')
const {handle}=require('../cloudfunctions/tinyFamily/core')
const mem=new Map()
let uid='owner'
const cloud={
 init(){},getWXContext:()=>({OPENID:uid,APPID:require('../project.config.json').appid}),
 database:(config)=>({runTransaction:fn=>fn({collection:name=>{
   assert.equal(name,'tinyjar_private')
   return {doc:k=>({
    get:async()=>{
      if(!mem.has(k)&&config?.throwOnNotFound!==false)throw Error('document does not exist')
      return {data:structuredClone(mem.get(k))??null}
    },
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
 assert.equal((await api.main({action:'status'})).role,'')
 assert.equal(mem.size,0)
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

async function verifyMe(){
  let page
  const family={call:async()=>({role:'viewer',approved:true,write:true,name:'测试'})}
  require('node:vm').runInNewContext(fs.readFileSync(__dirname+'/../miniprogram/pages/me/me.js','utf8'),{
    Page:p=>page=p,require:k=>k.endsWith('familySync')?family:{load:()=>({baby:{name:'样本'}})}
  })
  page.setData=patch=>Object.assign(page.data,patch)
  await page.onShow()
  assert.equal(page.data.status,'家庭记录者')
  family.call=async()=>{throw Error('internal')}
  await page.onShow()
  assert.equal(page.data.name,'')
  assert.equal(page.data.baby,'样本')
  assert.match(page.data.status,/本机功能/)
}
verifyMe().catch(e=>{console.error(e);process.exitCode=1})
