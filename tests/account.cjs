const assert=require('node:assert/strict')
const {handle}=require('../cloudfunctions/tinyFamily/core')
const mode=require('../miniprogram/utils/accountMode')
assert.equal(mode.enabled,false)
mode.enabled=true
mode.env='fiction'
let db=new Map(), tail=Promise.resolve(), fail='', user='A', calls=0
function send(who,op,fields={}) {
  const run=tail.then(async()=>{
    const copy=structuredClone(db)
    const tx={
      async get(k){if(fail==='read')throw Error('timeout');return copy.get(k)??null},
      async set(k,v){copy.set(k,v)},
      async remove(k){copy.delete(k);if(fail==='remove')throw Error('interrupted')}
    }
    const r=await handle(tx,who,{action:'account',op,...fields})
    db=copy
    return r
  })
  tail=run.catch(()=>{})
  return run
}
const signup=()=>send('A','register',{confirm:true})
async function test(){
  assert.deepEqual(await send('A','login'),{unregistered:true})
  assert.equal(db.size,0)
  await assert.rejects(send('A','register'))
  const [a,b]=await Promise.all([signup(),signup()])
  assert.deepEqual(a.profile,b.profile)
  assert.notEqual(a.session,b.session)
  assert.equal((await signup()).profile.number,a.profile.number)
  assert.equal([...db.keys()].filter(k=>k.startsWith('profile:')).length,1)
  assert.ok([...db.keys()].every(k=>/^(profile|session|identity|number):/.test(k)))
  const edit={version:1,nickname:'样本',avatar:'🐳'}
  const saved=await send('A','edit',{...edit,session:a.session})
  const stale=await send('A','edit',{...edit,nickname:'过期',session:b.session})
  assert.equal(stale.conflict,true)
  assert.deepEqual(stale.profile,saved.profile)
  fail='read'
  await assert.rejects(signup(),/timeout/)
  fail=''
  assert.deepEqual((await send('A','login')).profile,saved.profile)
  await assert.rejects(send('B','read',{session:a.session}))
  await send('A','logout',{session:a.session})
  await assert.rejects(send('A','read',{session:a.session}))
  const close={session:b.session,confirm:true,version:2}
  fail='remove'
  await assert.rejects(send('A','close',close))
  fail=''
  assert.equal((await send('A','progress',close)).closed,false)
  assert.deepEqual((await send('A','read',close)).profile,saved.profile)
  assert.ok((await send('A','close',close)).closed)
  const next=await signup()
  assert.notEqual(next.profile.number,a.profile.number)
  assert.ok((await send('A','close',close)).closed)
  assert.equal((await send('A','login')).profile.number,next.profile.number)
  await handle({get:async k=>db.get(k)||null,set:async(k,v)=>db.set(k,v)},'A',{action:'create',name:'样本'})
  await assert.rejects(send('A','close',{...close,session:next.session,version:1}),/家庭/)
  let modal,release
  const device=new Map()
  global.wx={getStorageSync:k=>device.get(k),setStorageSync:(k,v)=>device.set(k,v),removeStorageSync:k=>device.delete(k),showModal:o=>{modal=o},cloud:{init(){},async callFunction({data}){
    calls++
    const result=await send(user,data.op,data)
    if(data.op==='edit')await new Promise(r=>release=r)
    return {result}
  }}}
  require('../miniprogram/utils/familySync').notify()
  const page=require('../miniprogram/pages/me/accountPage')
  page.setData=p=>Object.assign(page.data,p)
  page.onShow()
  page.login()
  modal.success({confirm:false})
  assert.equal(calls,0)
  await page.run('login')
  const beforeReturn=calls
  const currentProfile=page.data.profile.number
  page.onHide()
  assert.equal(page.data.profile,null)
  const returnLoad=page.onShow()
  assert.equal(page.data.profile,null)
  await returnLoad
  assert.equal(page.data.profile.number,currentProfile)
  assert.equal(calls,beforeReturn+1)
  page.edit()
  page.input({detail:{value:'迟到的资料'}})
  const editing=page.save()
  await new Promise(r=>setImmediate(r))
  page.onHide()
  user='B'
  page.onShow()
  await new Promise(r=>setImmediate(r))
  assert.equal(page.data.profile,null)
  await page.run('register',{confirm:true})
  release()
  await editing
  assert.notEqual(page.data.profile.number,next.profile.number)
  assert.notEqual(page.data.profile.nickname,'迟到的资料')
  page.logout()
  page.onShow()
  assert.equal(page.data.profile,null)
  console.log('Account transaction and page simulation OK')
}
test().catch(e=>{console.error(e);process.exitCode=1})
