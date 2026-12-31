// Single-use tab handoff. Keep all record content out of storage and navigation URLs.
let next
function open(id,session){
  if(!id||!session?.token||!session.scope)return
  const ticket=next={id,token:session.token,scope:session.scope,until:Date.now()+15000}
  const clear=()=>{if(next===ticket)next=null}
  wx.switchTab({url:'/pages/timeline/timeline',fail:()=>{clear();wx.showToast({title:'打开失败，请重试',icon:'none'})}})
  setTimeout(clear,15000).unref?.()
}
function take(token){
  const t=next
  next=null
  return t&&t.until>Date.now()&&t.token===token?t:null
}
function allowed(ticket,s){
  if(!ticket||ticket.until<=Date.now()||ticket.scope!==s.scope||ticket.token!==s.token||!s.me?.write||s.problem)return false
  const row=s.rows.get(ticket.id)
  return !!(row&&!row.deleted&&!row.review&&!row.local&&!row.archived&&
    (row.type!=='sleep'||row.end)&&(s.me.manager||row.author===s.me.member))
}
module.exports={open,take,allowed}
