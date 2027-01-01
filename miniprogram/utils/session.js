const mode = require('./accountMode')
let initialized = false
async function call(op,session,fields={}) {
  if (!mode.env || (mode.env === 'tinyjar-d8gjp06be73af6f64' && !(mode.enabled && mode.dual))) throw Error('尚未启用兼容家庭服务')
  if (!initialized) {
    wx.cloud.init({env:mode.env,traceUser:false})
    initialized = true
  }
  const {result} = await wx.cloud.callFunction({
    name:'tinyFamily',config:{env:mode.env},data:{action:'account',op,session,...fields,...(['login','register','read'].includes(op)?{persistent:true}:{}),...(['read','household'].includes(op)&&session&&stored()?.token===session&&stored()?.optIn===true?{remember:true}:{}),...(fields.command==='pull'?{careSchema:2}:{})}
  }).catch(()=>{throw Error('账号服务暂时不可用，请重试')})
  if (!result || result.error) throw Error(result?.error || '请重试')
  return result
}

let current=null, selected=false, verified=false, associated=false
const memoryKey='tinyjar-session-v2'
function stored(){
  try{
    const saved=wx.getStorageSync?.(memoryKey)
    if(saved&&!volatile.has(saved.token)&&!diskQueue().includes(saved.token)&&/^[a-f0-9]{32}$/.test(saved.token))return saved
  }catch(_){}
  return null
}
function remember(token,closing=false,optIn=false){
  if(!wx.setStorageSync)return
  if(!token){if(wx.removeStorageSync)wx.removeStorageSync(memoryKey);else wx.setStorageSync(memoryKey,'');return}
  wx.setStorageSync(memoryKey,{token,closing,optIn:optIn===true})
}
function set(token,number){
  require('./localScope').identity(number)
  if(current!==token){
    associated=false
    verified=false
    selected=false
    try{if(number)selected=wx.getStorageSync?.('tj-selected:'+number)===true}catch(_){}
  }
  current=token
}
function confirmFamily(h){
  associated=!!(current&&h&&(h.member||h.stopped||h.role==="pending"))
  verified=!!(current&&h?.member&&typeof h.baby==="string"&&h.baby.trim()&&!h.stopped&&h.role!=='pending')
  select(verified)
  return verified
}
function select(b){
  if(!b)verified=false
  selected=b
  const number=require('./localScope').current()
  try{if(number)wx.setStorageSync?.('tj-selected:'+number,b)}catch(_){}
}
function invalidate(token){
  if(!token)return
  if(current===token)set(null)
  if(stored()?.token===token){
    try{remember(null)}catch(_){try{wx.setStorageSync(memoryKey,'')}catch(_){}}
  }
}
async function request(command,fields={}){
  const token=current
  if(!token)throw Error('请先到我的页面登录')
  const result=await call('household',token,{...fields,command}).catch(err=>{
    if(err.message==='请重新登录'&&current===token){
      invalidate(token)
      wx.reLaunch?.({url:'/pages/me/me'})
    }
    throw err
  })
  if(current!==token)throw Error('账号已切换')
  return result
}
// Only the current owner's local profile may supply a suggestion. Never upload on read.
function babySuggestion(family){
  if(family.baby||family.suggestedBaby)return family.baby||family.suggestedBaby
  if(!family.owner&&family.role!=='none'&&family.legacyRole!=='owner')return ''
  try{
    const local=require('./localScope')
    if(!local.current()||local.owner()!==local.current())return ''
    const name=require('./store').load().baby?.name
    return typeof name==='string'&&name.length<=12?name.trim():''
  }catch(_){return ''}
}
// Keep failed logout tokens isolated from credentials eligible for restore.
const queueKey='tinyjar-revoke-outbox-v1'
const volatile=new Set()
function diskQueue(){
  const ids=wx.getStorageSync?.(queueKey)
  // Malformed entries must not disable logout or discard valid pending requests.
  const values=Array.isArray(ids)?ids:[ids]
  return [...new Set(values.filter(id=>typeof id==='string'&&/^[a-f0-9]{32}$/.test(id)))]
}
function pending(){
  let disk=[]
  try{disk=diskQueue()}catch(_){}
  return [...new Set([...volatile,...disk])]
}
function queueLogout(token){
  if(!token)return true
  volatile.add(token)
  try{
    wx.setStorageSync(queueKey,[...new Set([...diskQueue(),token])])
    return diskQueue().includes(token)
  }catch(_){return false}
}
function clearSaved(){
  try{remember(null);return true}catch(_){}
  try{wx.setStorageSync(memoryKey,'');return true}catch(_){return false}
}
let flushing,again=false
function flush(){
  if(flushing){again=true;return flushing}
  flushing=Promise.resolve().then(async()=>{
    do{
      again=false
      for(const token of pending()){
        try{
          const result=await call('logout',token)
          if(!result.loggedOut)continue
          if(wx.getStorageSync?.(memoryKey)?.token===token&&!clearSaved())continue
          volatile.delete(token)
          const disk=diskQueue()
          if(disk.includes(token))wx.setStorageSync(queueKey,disk.filter(t=>t!==token))
        }catch(_){ /* Retry on foreground or network recovery. */ }
      }
    }while(again)
  }).finally(()=>{flushing=null})
  return flushing
}
module.exports={confirmFamily,associated:()=>associated,familyVerified:()=>verified,invalidate,clearSaved,queueLogout,flush,pending,babySuggestion,set,call,request,stored,remember,token:()=>current,selected:()=>selected,select}
