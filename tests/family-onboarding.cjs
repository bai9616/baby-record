const assert=require('node:assert/strict')
const household=require('../cloudfunctions/tinyFamily/household')
const db=new Map()
const tx={get:async k=>structuredClone(db.get(k)??null),set:async(k,v)=>db.set(k,structuredClone(v)),remove:async k=>db.delete(k)}
const send=(u,command,args={})=>household(tx,u,u,{command,...args},Date.now())
const auth=require('../miniprogram/utils/session')
const page=require('../miniprogram/pages/family/members')
const event=dataset=>({currentTarget:{dataset}})
const tick=()=>new Promise(r=>setImmediate(r))
async function test(){
 await assert.rejects(send('a','create',{confirm:true,name:'爸爸',baby:'桃',startSharing:true}))
 assert.equal((await send('a','status')).role,'none')
 await send('a','link',{confirm:true,baby:'桃'})
 let ok=false
 global.wx={showModal:o=>o.success({confirm:ok})}
 auth.request=(cmd,args)=>send('a',cmd,args)
 auth.token=()=>true
 auth.select=()=>{}
 page.setData=x=>Object.assign(page.data,x)
 page.onShow()
 await tick()
 assert.equal(page.data.baby,'桃')
 page.choose(event({key:'name',value:'爸爸'}))
 page.act(event({cmd:'create'}))
 await tick()
 assert.equal((await send('a','status')).role,'none')
 ok=true
 page.act(event({cmd:'create'}))
 await tick()
 assert.equal(page.data.family.baby,'桃')
 assert.equal(page.data.family.write,true)
 assert(!page.data.available.includes('爸爸'))
 page.act(event({cmd:'invite'}))
 await tick()
 const code=page.data.invite
 const preview=await send('b','inspectInvite',{code})
 assert.deepEqual(preview,{preset:'viewer',relation:'妈妈',startDay:page.data.startDay,endDay:''})
 await send('b','join',{code,name:'妈妈',confirm:true,acceptPreset:'viewer'})
 await page.refresh()
 assert.equal(page.data.family.members[0].role,'pending')
 const member=page.data.family.members[0].id
 page.act(event({cmd:'approve',member}))
 await tick()
 const state=await send('b','status')
 assert.equal(state.write,false)
 assert.equal(state.baby,'桃')
 assert.equal(state.suggestedBaby,undefined)
 console.log('PASS one nickname, cancel, create and share, invite, approve, read only')
}
test().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>page.onHide())
