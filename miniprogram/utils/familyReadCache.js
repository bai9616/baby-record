// A display copy only. Always validate membership, scope and change sequence online first.
const local=require('./localScope')
const key='tinyjar-care-view-v1'
function matches(h){
  return !!(local.current()&&h?.member&&h.scope&&h.baby&&!h.stopped&&Number.isSafeInteger(h.seq)&&h.seq>0)
}
function read(h){
  if(!matches(h))return
  try{
    const c=wx.getStorageSync(key)
    if(!c||c.account!==local.current()||c.scope!==h.scope||c.member!==h.member||c.role!==h.role||c.seq!==h.seq||
      c.from!==h.from||c.end!==h.endDay||!Array.isArray(c.rows)||c.rows.length!==c.count)return
    if(!c.rows.every(x=>x&&x.id&&Number.isSafeInteger(x.ts)&&!x.deleted))return
    return c.rows
  }catch(_){}
}
function save(h,rows,cursor){
  if(!matches(h)||h.seq!==cursor||!rows.length||rows.length>1500)return
  try{
    const entry={scope:h.scope,account:local.current(),member:h.member,role:h.role,from:h.from,end:h.endDay,seq:cursor,count:rows.length,rows}
    if(JSON.stringify(entry).length<220000)wx.setStorageSync(key,entry)
  }catch(_){/* Optional cache cannot block the queue or cloud reads. */}
}
module.exports={read,save}
