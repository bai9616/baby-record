const assert=require('node:assert/strict')
const {handle}=require('../cloudfunctions/tinyFamily/core')
const db=new Map()
const tx={get:async k=>structuredClone(db.get(k)??null),set:async(k,v)=>db.set(k,structuredClone(v)),remove:async k=>db.delete(k)}
const day=86400000
let now=Date.now()
const send=(id,op,session,extra={})=>handle(tx,id,{action:'account',op,session,...extra},now)
async function test(){
 const fixed=await send('P','register','',{confirm:true,persistent:true})
 const t0=now
 now+=day*366
 assert.equal((await send('P','read',fixed.session)).profile.number,fixed.profile.number)
 await assert.rejects(send('other','read',fixed.session))
 await send('P','revokeAll',fixed.session,{confirm:true})
 await assert.rejects(send('P','read',fixed.session))
 now=t0

 const {session,profile}=await send('A','register','',{confirm:true,remember:true})
 const temporary=await send('A','login','',{remember:false})
 await send('A','read',temporary.session,{remember:true})
 assert.equal(db.get('session:'+temporary.session).remember,false)
 const bounded=await send('A','login','',{remember:true})
 const old=await send('A','login','')
 const expired=await send('A','login','')
 const read={startup:'journey',remember:true}
 const legacy=db.get('session:'+old.session)
 delete legacy.remember
 delete legacy.until
 delete legacy.issuedAt
 await send('A','read',old.session,read)
 assert.notEqual(legacy.remember,true)
 assert.notEqual(db.get('session:'+old.session).remember,true)
 legacy.until=now+91*day
 await assert.rejects(send('A','read',old.session,read))
 delete legacy.until
 const huge=await send('A','login','',{remember:true})
 db.get('session:'+huge.session).until=now+100*day
 await assert.rejects(send('A','read',huge.session,read))
 now+=60*day
 await assert.rejects(send('B','read',session,read))
 await assert.rejects(send('A','read',expired.session,read))
 await assert.rejects(send('A','read',session))
 assert.equal((await send('A','read',session,read)).profile.number,profile.number)
 await assert.rejects(send('A','read',old.session,read))
 assert.equal(db.get('session:'+session).expires,now+day)
 now+=2*day
 await send('A','logout',session)
 await assert.rejects(send('A','read',session,read))
 db.delete('session:'+old.session)
 await assert.rejects(send('A','read',old.session,read))
 now+=27*day
 await send('A','read',bounded.session,read)
 now+=day
 await assert.rejects(send('A','read',bounded.session,read))
 const active=await send('A','login','',{remember:true})
 const another=await send('A','login','',{remember:true})
 await assert.rejects(send('B','revokeAll',active.session,{confirm:true}))
 await assert.rejects(send('A','revokeAll',active.session))
 await send('A','revokeAll',active.session,{confirm:true})
 for(const t of [active,another])await assert.rejects(send('A','read',t.session,read))
 const fresh=await send('A','login','')
 assert.equal((await send('A','read',fresh.session)).profile.number,profile.number)
 console.log('PASS 90-day hard limit and revoke-all across sessions')
 console.log('PASS remembered account: 60 days, legacy, wrong WeChat, logout and revocation')
}
test().catch(e=>{console.error(e);process.exitCode=1})
