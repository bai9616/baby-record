const assert=require('node:assert/strict')
const {handle}=require('../cloudfunctions/tinyFamily/core')
const db=new Map()
const tx={get:async k=>structuredClone(db.get(k)??null),set:async(k,v)=>db.set(k,structuredClone(v)),remove:async k=>db.delete(k)}
const day=86400000
let now=Date.now()
const send=(id,op,session,extra={})=>handle(tx,id,{action:'account',op,session,...extra},now)
async function test(){
 const {session,profile}=await send('A','register','',{confirm:true,remember:true})
 const old=await send('A','login','')
 const expired=await send('A','login','')
 const read={startup:'journey',remember:true}
 await send('A','read',old.session,read)
 now+=60*day
 await assert.rejects(send('B','read',session,read))
 await assert.rejects(send('A','read',expired.session,read))
 await assert.rejects(send('A','read',session))
 assert.equal((await send('A','read',session,read)).profile.number,profile.number)
 assert.equal((await send('A','read',old.session,read)).profile.number,profile.number)
 assert.equal(db.get('session:'+session).expires,now+day)
 now+=2*day
 await send('A','logout',session)
 await assert.rejects(send('A','read',session,read))
 db.delete('session:'+old.session)
 await assert.rejects(send('A','read',old.session,read))
 console.log('PASS remembered account: 60 days, legacy, wrong WeChat, logout and revocation')
}
test().catch(e=>{console.error(e);process.exitCode=1})
