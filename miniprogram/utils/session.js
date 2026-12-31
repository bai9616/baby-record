const mode = require('./accountMode')
let initialized = false
async function call(op,session,fields={}) {
  if (!mode.env || (mode.env === 'tinyjar-d8gjp06be73af6f64' && !(mode.enabled && mode.dual))) throw Error('尚未启用兼容家庭服务')
  if (!initialized) {
    wx.cloud.init({env:mode.env,traceUser:false})
    initialized = true
  }
  const {result} = await wx.cloud.callFunction({
    name:'tinyFamily',config:{env:mode.env},data:{action:'account',op,session,...fields,...(['login','register','read','household'].includes(op)?{remember:true}:{}),...(fields.command==='pull'?{careSchema:2}:{})}
  }).catch(()=>{throw Error('账号服务暂时不可用，请重试')})
  if (!result || result.error) throw Error(result?.error || '请重试')
  return result
}

let current=null, selected=false
const memoryKey='tinyjar-session-v2'
function stored(){
  try{
    const saved=wx.getStorageSync?.(memoryKey)
    if(saved&&/^[a-f0-9]{32}$/.test(saved.token))return saved
  }catch(_){}
  return null
}
function remember(token,closing=false){
  if(!wx.setStorageSync)return
  if(!token){wx.removeStorageSync(memoryKey);return}
  wx.setStorageSync(memoryKey,{token,closing})
}
function set(token,number){
  require('./localScope').identity(number)
  if(current!==token){
    selected=false
    try{if(number)selected=wx.getStorageSync?.('tj-selected:'+number)===true}catch(_){}
  }
  current=token
}
function select(b){
  selected=b
  const number=require('./localScope').current()
  try{if(number)wx.setStorageSync?.('tj-selected:'+number,b)}catch(_){}
}
async function request(command,fields={}){
  const token=current
  if(!token)throw Error('请先到我的页面登录')
  const result=await call('household',token,{...fields,command})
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
module.exports={babySuggestion,set,call,request,stored,remember,token:()=>current,selected:()=>selected,select}
