const auth=require('./session')
const local=require('./localScope')
let pending
function open(kind,day,scope=''){
  if(!['growth','diary'].includes(kind)||!require('./photoTimeline').isDate(day))return
  const item=pending={kind,day,scope,token:auth.token(),owner:local.current(),until:Date.now()+15000}
  function clear(){if(pending===item)pending=null}
  wx.switchTab({url:'/pages/journey/journey',fail:()=>{clear();wx.showToast({title:'打开失败，请重试',icon:'none'})}})
  setTimeout(clear,15000).unref?.()
}
function take(scope){
  const item=pending
  pending=null
  if(item&&item.scope===scope&&item.token===auth.token()&&item.owner===local.current()&&item.until>Date.now())return item
}
module.exports={open,take}
