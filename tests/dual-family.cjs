const assert=require('node:assert/strict')
const base=process.env.TJ_DUAL_ROOT||require('node:path').resolve(__dirname,'..')
const get=f=>require(base+'/miniprogram/'+f)
const mode=get('utils/accountMode')
if(process.env.TJ_DUAL_ROOT)assert.ok(mode.enabled&&mode.dual&&mode.env)
else Object.assign(mode,{enabled:true,dual:true,env:'fixture'})
const local=get('utils/localScope'),F=get('utils/familySync'),auth=get('utils/session')
const token='3'.repeat(32),original={baby:{name:'样本'},records:[],extension:{untouched:true}}
const values=new Map([[F.KEY,token],['baby-record-v1',structuredClone(original)]])
let page,seen=[]
global.Page=p=>{page=p}
global.wx={getFileSystemManager:()=>({}),getStorageSync:k=>structuredClone(values.get(k)),getStorageInfoSync:()=>({keys:[...values.keys()]}),
  cloud:{init(){},callFunction:async({data})=>{
    seen.push(data.action)
    return {result:{role:'admin',version:1,serverTime:Date.now(),from:1}}
  }}}
async function test(){
  get('pages/me/me')
  assert.ok(page.data.dualFamily)
  get('pages/family/legacy')
  assert.ok(page.run&&!page.data.membersMode)
  await auth.call('login','')
  await F.refresh()
  assert.deepEqual(seen,['account','status','sync'])
  values.delete('baby-record-v1')
  await assert.rejects(F.refresh(),/暂停同步/)
  values.set('baby-record-v1',structuredClone(original))
  values.set('tinyjar-local-owner-v1','a'.repeat(32))
  local.identity('b'.repeat(32))
  await assert.rejects(F.refresh(),/原本机档案/)
  local.identity('a'.repeat(32))
  const pending=F.refresh()
  local.identity('b'.repeat(32))
  await assert.rejects(pending)
  assert.equal(seen.filter(x=>x==='sync').length,1)
  assert.deepEqual(values.get('baby-record-v1'),original)
  assert.equal(values.get(F.KEY),token)
  console.log('Dual client: legacy route, original owner, missing storage and account switch OK')
}
test().catch(e=>{console.error(e);process.exitCode=1})
