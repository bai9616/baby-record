const assert=require('node:assert/strict')
const {serve}=require('../cloudfunctions/previewRead')
const {hash}=require('../cloudfunctions/previewRead/access')
const {issue}=require('../cloudfunctions/previewToken')
const now=Date.parse('2027-01-01T16:09:00+08:00')
const uid='a'.repeat(32),number='b'.repeat(32),gid='c'.repeat(32),session='d'.repeat(32),owner='test',pf=hash(number)
const m={uid,id:'test-member',epoch:1,role:'owner',from:1}
const g={id:gid,baby:{id:uid,name:'样本'},members:[m],rows:[
 {type:'milk',ts:now-1000,value:140,familyNote:'PRIVATE'},
 {type:'milk',ts:now-2000,value:120,review:true},
 {type:'water',ts:now-3000,value:30},
 {type:'readyMilk',ts:now-4000,value:20},
 {type:'sleep',ts:now-35*60000,end:now},
 {type:'diaper',ts:now,value:'混合'},
 {type:'milk',ts:now,value:50,private:true},{type:'photo',ts:now,value:'PRIVATE'}]}
const db=new Map([['identity:'+owner,{uid}],['profile:'+uid,{owner,number}],['membership:'+uid,{gid}],['house:'+gid,g],['session:'+session,{owner,uid,expires:now+86400000}]])
const get=async k=>db.get(k)
const mint=(op='issue',identity=pf)=>issue(get,t=>db.set('preview:current',t),owner,{op,session},identity,now)
async function test(){
 assert.equal(await mint('issue','wrong'),undefined)
 const first=await mint(),second=await mint()
 assert.ok(!JSON.stringify([...db]).includes(second.token))
 const origin='http://127.0.0.1:8765'
 const call=(token=second.token,e={},at=now)=>serve({headers:{origin,authorization:'Bearer '+token},httpMethod:'POST',body:'{}',...e},cb=>cb(get),pf,at)
 const before=JSON.stringify([...db])
 assert.equal((await call('')).statusCode,401)
 assert.equal((await call(first.token)).statusCode,401)
 assert.equal((await call(undefined,{},now+600000)).statusCode,401)
 assert.equal((await call(undefined,{body:'{"familyId":"other"}'})).statusCode,400)
 assert.equal((await call(undefined,{httpMethod:'GET'})).statusCode,405)
 assert.equal((await call(undefined,{httpMethod:'OPTIONS'})).statusCode,204)
 assert.equal((await call(undefined,{headers:{origin:'https://invalid.example'}})).headers['Access-Control-Allow-Origin'],undefined)
 const response=await call()
 assert.equal(response.statusCode,200)
 assert.equal(response.headers['Cache-Control'],'no-store')
 const data=JSON.parse(response.body).data
 assert.equal(data.summary.sleepMinutes,35)
 assert.equal(data.summary.feedMl,160)
 assert.equal(data.summary.waterMl,30)
 assert.equal(data.summary.peeCount,1)
 assert.equal(data.summary.poopCount,1)
 for(const s of ['PRIVATE',uid,number,gid,session,'test-member','photo'])assert.ok(!response.body.includes(s))
 assert.equal(JSON.stringify([...db]),before)
 m.role='viewer'
 assert.equal((await call()).statusCode,401)
 m.role='owner'
 for(let n=1;n<10;n++)assert.equal((await call()).statusCode,200)
 assert.equal((await call()).statusCode,429)
 await mint('revoke')
 assert.equal((await call()).statusCode,401)
 console.log('PASS preview read-only, rotation, isolation, scope, 10 min, revoke, CORS, throttle, totals')
}
test().catch(e=>{console.error(e);process.exitCode=1})
