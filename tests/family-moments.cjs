const assert=require('node:assert/strict')
const household=require('../cloudfunctions/tinyFamily/household')
const db=new Map(),tx={get:async k=>structuredClone(db.get(k)??null),set:async(k,v)=>db.set(k,structuredClone(v)),remove:async k=>db.delete(k)}
let now=100
const call=(u,command,args={})=>household(tx,u,u,{command,...args},++now)
async function send(u,c,args={}){
 const s=await call(u,'status')
 return call(u,c,{scope:s.scope,confirm:true,...args})
}
const list=u=>send(u,'moments')
const post=(u,text='sample',opId='test_op_1')=>send(u,'postMoment',{opId,text})
async function test(){
 await send('A','create',{name:'甲',guardian:true,startSharing:true,baby:'桃'})
 await post('A','older')
 const {code}=await send('A','invite',{preset:'viewer'})
 await send('B','join',{code,name:'乙',acceptPreset:'viewer'})
 await assert.rejects(list('B'))
 const member=(await call('A','status')).members[1].id
 await send('A','approve',{member,preset:'viewer'})
 assert.deepEqual((await list('B')).posts,[])
 await post('A','new','test_op_2')
 await post('A','new','test_op_2')
 const visible=await list('B')
 assert.equal(visible.posts.length,1)
 assert.equal(visible.posts[0].text,'new')
 assert.equal(visible.write,false)
 await assert.rejects(post('B'))
 await send('A','role',{member,role:'writer'})
 const scope=(await call('B','status')).scope
 await assert.rejects(send('B','withdrawMoment',{target:visible.posts[0].id,page:0}))
 await assert.rejects(send('B','postMoment',{text:'',opId:'test_op_3',photo:'file://private'}))
 await post('B')
 const own=(await list('B')).posts[0]
 await send('B','withdrawMoment',{target:own.id,page:0})
 assert.deepEqual((await list('B')).posts.map(x=>x.text),['new','older'])
 await send('A','role',{member,role:'viewer'})
 await assert.rejects(call('B','postMoment',{scope,opId:'test_op_4',text:'forged',confirm:true}))
 await send('A','remove',{member})
 await assert.rejects(list('B'))
 await send('A','stop')
 await assert.rejects(list('A'))
 await send('A','dissolve')
 assert(![...db.keys()].some(k=>k.startsWith('moments:')))
 const auth=require('../miniprogram/utils/session')
 const album=require('../miniprogram/pages/journey/album')
 require('../miniprogram/utils/accountMode').enabled=true
 auth.token=()=>true
 auth.selected=()=>true
 let role='writer'
 auth.request=async c=>c==='status'?{member:'a',scope:role,baby:'桃'}:{page:0,posts:[{at:1,text:'sample'}],write:role==='writer'}
 const p={invalidateImport(){},draw(){this.setData({growthList:album.database(this).records})},data:{},setData(x){Object.assign(this.data,x)}}
 try{
   album.show(p,true)
   await new Promise(r=>setImmediate(r))
   assert(p.data.albumWrite)
   p.setData({growthSheet:{text:'draft'}})
   role='viewer'
   await album.refresh(p)
   await new Promise(r=>setImmediate(r))
   assert(!p.data.albumWrite)
   assert.equal(p.data.growthSheet,null)
 }finally{album.hide(p)}
 assert.equal(p.data.growthList.length,0)
 console.log('PASS household moments audience, writer, withdrawal, downgrade, removal, stop, cleanup')
}
test().catch(e=>{console.error(e);process.exitCode=1})
