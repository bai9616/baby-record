// Recover a previously verified identity before choosing a local storage key.
// Never infer the owner from a saved number or register an account on launch.
const auth=require('./session')
const mode=require('./accountMode')
const scope=require('./localScope')

function resume(page,ready){
  const ticket=page.resumeTicket={}
  const valid=()=>ticket===page.resumeTicket
  const saved=mode.enabled&&!auth.token()&&auth.stored()
  if(!saved||saved.closing){
    if(page.data.resumeMessage)page.setData({resumeMessage:''})
    return ready()
  }
  const same=()=>valid()&&!auth.token()&&auth.stored()?.token===saved.token
  page.setData({resumeMessage:'正在核对账号和家庭…',resumeRetry:false})
  return (async()=>{
    try{
      const {profile}=await auth.call('read',saved.token)
      if(!same())return
      if(!/^[a-f0-9]{32}$/.test(profile?.number))throw Error('请重新登录')
      let family
      try{
        family=await auth.call('household',saved.token,{command:'status'})
      }catch(err){
        if(err.message==='请重新登录')throw err
      }
      if(!same())return
      auth.set(saved.token,profile.number)
      if(family)auth.select(!!(family.member&&family.baby&&!family.stopped&&family.role!=='pending'))
    }catch(err){
      if(!same())return
      if(scope.owner()){
        page.setData({resumeMessage:err.message==='请重新登录'?'请到「我的」重新登录，解锁原档案':'暂时无法核对本人身份，原档案仍受保护，请联网重试',resumeRetry:true})
        return
      }
    }
    if(valid()){
      page.setData({resumeMessage:'',resumeRetry:false})
      return ready()
    }
  })()
}
module.exports=resume
