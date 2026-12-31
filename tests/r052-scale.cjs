const assert=require('node:assert/strict')
const {moments,clear}=require('../cloudfunctions/tinyFamily/moments')
const data=new Map()
const tx={get:async k=>structuredClone(data.get(k)),set:async(k,v)=>data.set(k,structuredClone(v)),remove:async k=>data.delete(k)}
const g={baby:{name:'fixture'},id:'fixture'},m={role:'owner',id:'a',name:'A'}
const start=Date.UTC(2024,0,1)
const post=i=>moments(tx,g,m,{command:'postMoment',opId:'fixture_'+i,text:'图片'+i,photo:'data:image/jpeg;base64,/9j/'+('A'.repeat(95960)),confirm:true},start+i)
async function test(){
 for(let i=0;i<1095;i++)await post(i)
 assert.equal(g.albumPages,183)
 await post(0)
 assert.equal(g.albumRevision,1095)
 const list=async member=>{
   let bucket,all=[]
   do{
    const r=await moments(tx,g,member,{command:'moments',indexOnly:true,bucket})
    assert.ok(!JSON.stringify(r).includes('base64'))
    all.push(...r.posts)
    bucket=r.bucket-1
   }while(bucket>=0)
   return all
 }
 const rows=await list(m)
 assert.equal(new Set(rows.map(x=>x.id)).size,1095)
 const viewer={role:'viewer',id:'v',range:{from:start+1,until:start+8}}
 assert.equal((await list(viewer)).length,7)
 const source=rows.at(-1)
 const read=member=>moments(tx,g,member,{command:'moments',page:source.page})
 assert.equal((await read(viewer)).posts.some(x=>x.id===source.id),false)
 assert.equal((await read(m)).posts.find(x=>x.id===source.id).photo.length,95987)
 const action={command:'withdrawMoment',confirm:true,page:source.page,target:source.id,version:1}
 await assert.rejects(moments(tx,g,viewer,action))
 await moments(tx,g,m,action)
 assert.equal((await list(m)).length,1094)
 await clear(tx,g)
 assert.equal(g.clearingAlbum,true)
 while(await clear(tx,g)){}
 assert.deepEqual([...data.keys()],['house:fixture'])
 console.log('PASS 1095 near-limit payloads, 183 pages, scoped reads, retry, removal, resumed cleanup')
}
test().catch(e=>{console.error(e);process.exitCode=1})
