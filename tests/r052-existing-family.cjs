const assert=require('node:assert/strict')
const root='../miniprogram/'
Object.assign(require(root+'utils/accountMode'),{enabled:true,dual:true,familyOnly:true,env:'mock'})
const token='a'.repeat(32),profile={number:'b'.repeat(32)},disk=new Map()
let family,url,offline=false
global.wx={getFileSystemManager:()=>({}),env:{USER_DATA_PATH:"mock"},getStorageSync:k=>disk.get(k),setStorageSync:(k,v)=>disk.set(k,v),getStorageInfoSync:()=>({keys:[...disk.keys()]}),
 switchTab:o=>url=o.url,navigateTo:o=>url=o.url,stopPullDownRefresh(){},
 cloud:{init(){},async callFunction({data}){
 if(data.op==='household'){
 assert.equal(data.command,'status')
 if(offline)throw Error()
 return {result:family}
 }
 assert.ok(['login','read'].includes(data.op))
 return {result:{profile,...(data.op==='login'?{session:token}:{})}}
 }}}
const auth=require(root+'utils/session'),me=require(root+'pages/me/accountPage')
const blank={records:[],baby:{},stop:-1}
require(root+'utils/store').load=()=>blank
const needed=()=>require(root+'utils/onboarding').needed(blank)
function page(){auth.set(null);url='';return {...me,active:true,data:{...me.data},setData(o){Object.assign(this.data,o)}}}
;(async()=>{
 for(const role of ['owner','viewer','writer']){
  family={member:'m',baby:'sample',role,scope:'isolated'}
  const p=page()
  await p.startLogin()
  assert.equal(url,'/pages/journey/journey')
  assert.equal(needed(),false)
  assert.equal(auth.selected(),true)
 }
 const p=page()
 offline=true
 await p.startLogin()
 assert.equal(url,'')
 assert.ok(p.data.error)
 offline=false
 await p.onPullDownRefresh()
 assert.equal(auth.familyVerified(),true)
 assert.equal(url,'/pages/journey/journey')
 for(family of [{role:'none'},{role:'pending'},{member:'m',role:'viewer',baby:'sample',stopped:true}]){
  await page().startLogin()
  assert.equal(auth.familyVerified(),false)
  assert.equal(auth.selected(),false)
  assert.equal(url,family.role==='none'?'/pages/journey/journey':'/pages/family/family')
 }
 assert.deepEqual(blank,{records:[],baby:{},stop:-1})
 console.log('PASS fresh device login, viewer, writer, offline retry, new, pending, stopped')
})().catch(e=>{console.error(e);process.exitCode=1})
