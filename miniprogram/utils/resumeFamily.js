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

function resume(page,ready,startup){
  const ticket=page.resumeTicket={}
  const valid=()=>ticket===page.resumeTicket
  const saved=mode.enabled&&!auth.token()&&auth.stored()
  if(!saved||saved.closing){
    if(page.data.resumeMessage)page.setData({resumeMessage:''})
    return ready()
  }
  const token=saved.token
  const same=()=>{
    const current=auth.stored()
    return valid()&&!auth.token()&&current?.token===token&&!current.closing
  }
  page.setData({resumeMessage:'pending',resumeRetry:false})
  const hint=setTimeout(()=>{
    if(same()&&page.data.resumeMessage==='pending')page.setData({resumeMessage:'正在核对账号和家庭…'})
  },650)
  return (async()=>{
    let family
    try{
      const {profile,family:status}=await restore(token,startup)
      if(!same())return
      if(!/^[a-f0-9]{32}$/.test(profile?.number))throw Error('请重新登录')
      family=status
      auth.set(token,profile.number)
      if(family)auth.select(!!(family.member&&family.baby&&!family.stopped&&family.role!=='pending'))
    }catch(err){
      if(!same())return
      if(mode.dual||scope.owner()){
        page.setData({resumeMessage:err.message==='请重新登录'?'请到「我的」重新登录，解锁原档案':'暂时无法核对本人身份，原档案仍受保护，请联网重试',resumeRetry:true})
        return
      }
    }
    if(valid()){
      page.setData({resumeMessage:'',resumeRetry:false})
      return ready(family)
    }
  })().finally(()=>clearTimeout(hint))
}
module.exports=resume
