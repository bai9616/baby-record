const assert=require('node:assert/strict')
global.wx={getStorageSync:()=>'',getFileSystemManager:()=>({}),env:{}}
const auth=require('../miniprogram/utils/session')
const album=require('../miniprogram/pages/journey/album')

const I=require('../miniprogram/utils/insights')
const house=require('../cloudfunctions/tinyFamily/household')
const now=Date.parse('2027-01-02T12:00:00+08:00')
async function test(){
  const records=[{type:'milk',value:120},{type:'milk',value:150},{type:'milk',value:150},{type:'water',value:90},{type:'milk',value:90,review:true}]
  assert.deepEqual(I.commonAmounts(records,[90,120,150]),[150,120,90])


  const plot=require('../miniprogram/utils/carePlot')
  const doses=plot(['1','2'].map(qty=>({ts:now,name:'AD',qty,unit:'粒'})),'supp',now-1,now+1,'week')
  assert.equal(doses.tracks.length,1)
  assert.equal(doses.tracks[0].points[0].n,2)
  const data=new Map()
  const tx={get:async k=>structuredClone(data.get(k)??null),set:async(k,v)=>data.set(k,structuredClone(v)),remove:async k=>data.delete(k)}
  const call=(command,fields={})=>house(tx,'a','a',{command,...fields},now)
  await call('link',{baby:'样本',confirm:true})
  await call('create',{name:'甲',confirm:true})
  let h=await call('status')
  await call('share',{scope:h.scope,baby:'样本',guardian:true,confirm:true})
  h=await call('status')
  const cache=require('../miniprogram/utils/familyReadCache')
  const local=require('../miniprogram/utils/localScope')
  const store=new Map()
  wx.getStorageSync=k=>structuredClone(store.get(k)??'')
  wx.setStorageSync=(k,v)=>store.set(k,structuredClone(v))
  local.identity('sample')
  const visible={...h,seq:1},rows=[{id:'r1',ts:now}]
  cache.save(visible,rows,1)
  assert.deepEqual(cache.read(visible),rows)
  for(const change of [{seq:2},{scope:'other'},{stopped:true},{role:'viewer'},{member:'other'},{endDay:'2026-12-28'}])
    assert.equal(cache.read({...visible,...change}),undefined)
  local.identity('other')
  assert.equal(cache.read(visible),undefined)
  local.identity('')
  auth.token=()=>1
  const p={data:{},albumState:{token:1,posts:[]},setData(x){Object.assign(this.data,x)},draw(){}}
  let revision=1
  auth.request=async(cmd,args)=>{
    if(cmd==='status')return h
    assert.equal(cmd,'moments')
    const page=args.page??2
    return {revision,page,write:true,posts:page===1?[]:[{id:String(page),text:String(revision),at:page?now:now-10*86400000}]}
  }
  await album.refresh(p)
  await album.refresh(p,1)
  await album.refresh(p,0)
  assert.deepEqual(p.albumState.posts.map(x=>x.id),['2','0'])
  assert.equal(p.data.albumMore,false)
  revision++
  await album.refresh(p,0)
  assert.ok(p.albumState.posts.every(x=>x.text==='2'))
  const mode=require('../miniprogram/utils/accountMode')
  Object.assign(mode,{enabled:true,dual:true})
  const launch=require('../miniprogram/utils/resumeFamily')
  const saved={token:'t'.repeat(32)}
  auth.token=()=>null
  auth.stored=()=>saved
  let reads=0
  auth.call=async()=>{reads++;return {profile:{number:'a'.repeat(32)},family:h}}
  launch.preload('pages/journey/journey')
  await new Promise(resolve=>setImmediate(resolve))
  const view={data:{},setData(d){Object.assign(this.data,d)}}
  await launch(view,f=>assert.equal(f,h),'journey')
  assert.equal(reads,1)
  launch.preload('pages/journey/journey')
  launch.background()
  await launch(view,f=>assert.equal(f,h),'journey')
  assert.equal(reads,3)
  console.log('PASS cache isolation, presets, older history across empty page and revision change')
}
test().catch(e=>{console.error(e);process.exitCode=1})
