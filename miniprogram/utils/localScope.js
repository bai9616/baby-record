// The original keys stay in place. Only an explicit owner can reopen bound data.
const mode=require('./accountMode')
const marker='tinyjar-local-owner-v1'
let number=''
function owner(){
  if(typeof wx==='undefined'||typeof wx.getStorageSync!=='function')return ''
  if(!mode.enabled&&!wx.getStorageInfoSync?.().keys.includes(marker))return ''
  const value=wx.getStorageSync(marker)
  if(value===undefined||value===''){
    if(wx.getStorageInfoSync?.().keys.includes(marker))throw Error('本机归属异常，已停止读写')
    return ''
  }
  if(typeof value!=='string'||!/^[a-f0-9]{32}$/.test(value))throw Error('本机归属异常，已停止读写')
  return value
}
function key(k){
  const bound=owner()
  if(bound===number)return k
  if(!bound){
    const prefix='local:'+number+':'
    if(number&&wx.getStorageInfoSync?.().keys.some(x=>x.startsWith(prefix)))return prefix+k
    return k
  }
  return 'local:'+(number||'guest')+':'+k
}
function bind(){
  if(!number||owner())throw Error('无法关联，请先核对本机归属')
  wx.setStorageSync(marker,number)
  if(owner()!==number)throw Error('关联未确认')
}
function unbind(){
  if(!number||owner()!==number)throw Error('仅本人可解除关联')
  wx.removeStorageSync(marker)
  if(owner())throw Error('解除未确认')
}
function clear(){
  if(!mode.enabled&&!owner()&&!wx.getStorageInfoSync?.().keys.some(k=>k.startsWith('tj-outbox:')||k.startsWith('local:')))return wx.clearStorageSync()
  const list=['baby-record-r045-draft','tinyjar-quick-order-v1','tinyjar-verified-v1','baby-record-v1'].map(key)
  for(const k of list)wx.removeStorageSync(k)
}
module.exports={key,bind,unbind,clear,owner,identity:n=>{number=n||''},current:()=>number}
