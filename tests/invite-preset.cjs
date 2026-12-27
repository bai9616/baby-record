const assert=require('node:assert/strict')
const household=require('../cloudfunctions/tinyFamily/household')
const db=new Map()
const tx={get:async k=>structuredClone(db.get(k)??null),set:async(k,v)=>db.set(k,structuredClone(v)),remove:async k=>db.delete(k)}
let now=1000
const send=(uid,command,args={})=>household(tx,uid,uid,{confirm:true,command,...args},++now)
async function test(){
 const a=async(command,args)=>send('a',command,{scope:(await send('a','status')).scope,...args})
 await send('a','create',{name:'A'})
 await a('share',{baby:'fiction',guardian:true})
 await assert.rejects(a('invite',{preset:'admin'}))
 const {code}=await a('invite',{preset:'viewer',relation:'妈妈'})
 assert.deepEqual(await send('b','inspectInvite',{code}),{preset:'viewer',relation:'妈妈'})
 await assert.rejects(send('b','join',{code,name:'B',acceptPreset:'writer'}))
 const auth=require('../miniprogram/utils/session')
 let logged=false,route=''
 global.wx={switchTab:o=>route=o.url}
 auth.token=()=>logged
 auth.select=()=>{}
 auth.request=(cmd,args)=>send('b',cmd,args)
 const page=require('../miniprogram/pages/family/members')
 page.setData=d=>Object.assign(page.data,d)
 page.onLoad({invite:code})
 page.onShow()
 assert.equal(route,'/pages/me/me')
 logged=true
 page.onShow()
 await new Promise(r=>setImmediate(r))
 assert.equal(page.data.name,'妈妈')
 page.act({currentTarget:{dataset:{cmd:'join'}}})
 await new Promise(r=>setImmediate(r))
 assert.equal(page.data.family.role,'pending')
 assert.equal(page.data.family.baby,undefined)
 await assert.rejects(send('c','inspectInvite',{code}))
 const member=(await a('status')).members.find(x=>x.proposed).id
 await assert.rejects(a('approve',{member,preset:'writer'}))
 await a('approve',{member,preset:'viewer'})
 const approved=now
 await page.refresh()
 assert.equal(page.data.family.from,approved)
 assert.equal(page.data.family.write,false)
 assert.equal(route,'/pages/timeline/timeline')
 page.onHide()
 console.log('PASS invitation, consent, approval, automatic navigation')
}
test().catch(err=>{console.error(err);process.exitCode=1})
