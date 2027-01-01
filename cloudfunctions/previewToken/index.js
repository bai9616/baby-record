const {reader,verify,id,scope,hash}=require('./access')
const crypto=require('crypto')
async function issue(get,save,owner,e,pf,now){
  if(!id(e.session)||!['issue','revoke','available'].includes(e.op))return
  const s=await get('session:'+e.session)
  const link=await get('identity:'+owner)
  if(!s||s.owner!==owner||!link||link.uid!==s.uid||(link.epoch||0)!==(s.epoch||0)||
    !(s.persistent===true||s.expires>now&&(!s.until||s.until>now)))return
  const a=await get('profile:'+link.uid)
  if(!pf||!a||a.owner!==owner||!id(a.number)||hash(a.number)!==pf)return
  if(e.op==='revoke'){await save({revoked:true});return {ok:true}}
  const sessionHash=hash(e.session)
  const state=await verify(get,owner,sessionHash,pf)
  if(!state)return
  if(e.op==='available')return {ok:true}
  const token=crypto.randomBytes(32).toString('hex')
  const expires=now+600000
  await save({digest:hash(token),scope,owner,sessionHash,binding:state.binding,gid:state.g.id,issued:now,expires})
  return {ok:true,token,expires}
}
exports.issue=issue
exports.main=async e=>{
  try{
    if(typeof globalThis.WritableStream==='undefined')Object.assign(globalThis,require('stream/web'))
    const cloud=require('wx-server-sdk')
    cloud.init({env:cloud.DYNAMIC_CURRENT_ENV})
    const {OPENID,APPID}=cloud.getWXContext()
    if(!OPENID||APPID!=='wxf4075d878f3b5820')return {ok:false}
    return await cloud.database({throwOnNotFound:false}).runTransaction(t=>issue(reader(t),
      data=>t.collection('tinyjar_private').doc('preview:current').set({data}),
      hash(APPID+':'+OPENID),e,process.env.PREVIEW_PF_HASH,Date.now()))||{ok:false}
  }catch(_){return {ok:false}}
}
