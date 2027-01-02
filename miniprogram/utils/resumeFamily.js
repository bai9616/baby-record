// Recover a previously verified identity before choosing a local storage key.
// Never infer the owner from a saved number or register an account on launch.
const auth=require('./session')
const mode=require('./accountMode')
const scope=require('./localScope')

async function restore(token,startup){
  if(mode.dual){
    const result=await auth.call('read',token,{startup})
    // Older cloud functions only return the profile.
    if(!result.family)result.family=await auth.call('household',token,{command:'status'})
    return result
  }
  const [identity,family]=await Promise.all([
    auth.call('read',token),
    auth.call('household',token,{command:'status'}).catch(err=>{
      if(err.message==='请重新登录')throw err
    })
  ])
  return {...identity,family}
}

let flight,launch
function recover(token,startup){
  if(flight?.token===token)return flight.promise
  const job=flight={token}
  let timer
  const timeout=new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('核对超时')),12000)})
  job.promise=Promise.race([restore(token,startup),timeout]).finally(()=>{
    clearTimeout(timer)
    if(flight===job)flight=null
  })
  return job.promise
}
function resume(page,ready,startup){
  const ticket=page.resumeTicket={}
  const valid=()=>ticket===page.resumeTicket
  function reveal(family){
    // Prepare the new page while the previous route is still masked.
    const before=page.data.resumeMessage
    const result=ready(family)
    if(valid()&&before&&page.data.resumeMessage===before)
      page.setData({resumeMessage:'',resumeRetry:false,slowResume:false})
    return result
  }
  const saved=mode.enabled&&!auth.token()&&auth.stored()
  if(!saved||saved.closing){
    return reveal()
  }
  const token=saved.token
  const same=()=>valid()&&auth.stored()?.token===token&&!auth.stored()?.closing&&(!auth.token()||auth.token()===token)
  const stale=()=>{
    if(valid())page.setData({resumeMessage:'账号状态已变化，请重新进入',resumeRetry:true})
  }
  page.setData({resumeMessage:'pending',slowResume:false,resumeRetry:false,resumeLogin:false})
  // No account, family or record data is restored before server verification.
  if(startup==='timeline'){
    try{page.setData({night:wx.getStorageSync('tinyjar-record-night-v1')===true})}catch(_){}
  }
  const hint=setTimeout(()=>{
    if(same()&&page.data.resumeMessage==='pending')page.setData({slowResume:true})
  },650)
  return (async()=>{
    let family
    try{
      const early=launch
      launch=null
      const reuse=early?.token===token&&early.page===startup&&Date.now()-early.started<12000
      const {profile,family:status}=await (reuse?early.promise:recover(token,startup))
      if(!same())return stale()
      if(!/^[a-f0-9]{32}$/.test(profile?.number))throw Error('请重新登录')
      family=status
      auth.set(token,profile.number)
      if(family)auth.confirmFamily(family)
    }catch(err){
      if(!valid())return
      if(err.message==='请重新登录'&&!auth.token()&&!auth.stored()){
        page.setData({resumeMessage:'请到「我的」重新登录，解锁原档案',resumeRetry:false,resumeLogin:true})
        return
      }
      if(!same())return stale()
      if(err.message==='请重新登录'){
        auth.invalidate(token)
        page.setData({resumeMessage:'请到「我的」重新登录，解锁原档案',resumeRetry:false,resumeLogin:true})
        return
      }
      if(mode.dual||scope.owner()){
        page.setData({resumeMessage:'暂时无法核对本人身份，原档案仍受保护，请联网重试',resumeRetry:true})
        return
      }
    }
    if(valid()){
      return reveal(family)
    }
  })().finally(()=>clearTimeout(hint))
}
module.exports=resume
// Start the normal identity check during launch, before the first page is constructed.
module.exports.preload=path=>{
  if(!mode.dual||auth.token())return
  const saved=auth.stored()
  if(!saved||saved.closing)return
  const page=path==='pages/timeline/timeline'?'timeline':'journey'
  const promise=recover(saved.token,page)
  launch={token:saved.token,page,promise,started:Date.now()}
  promise.catch(()=>{if(launch?.promise===promise)launch=null})
}

module.exports.background=()=>{launch=null;flight=null}
