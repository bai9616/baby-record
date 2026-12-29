process.env.TINYJAR_FAMILY_MODE ??= 'dual'
// Node 16 exposes Web Streams via stream/web. The SDK's XML parser needs them on load.
if(typeof globalThis.WritableStream==='undefined'){
  const streams=require('stream/web')
  for(const key of ['WritableStream','ReadableStream','TransformStream']){
    if(!globalThis[key])globalThis[key]=streams[key]
  }
}
const cloud=require('wx-server-sdk')
const {handle}=require('./core')
cloud.init({env:cloud.DYNAMIC_CURRENT_ENV})
// 1.0.4 成员操作由服务端逐项鉴权。旧留言留在原库，不返回客户端。
const actions=new Set(['startSleep','endSleep','archive','history','publishDay','withdrawDay','record','grant','create','join','status','invite','cancelInvite','approve','revoke','enable','disable','sync'])
exports.main=async(event)=>{
  const {OPENID,APPID}=cloud.getWXContext()
  if(!OPENID || !APPID || APPID!==(process.env.TINYJAR_APPID || 'wxf4075d878f3b5820')) return {error:'请先配置小程序身份'}
  const accountMode=process.env.TINYJAR_ACCOUNT_TEST==='1'
  const dual=!accountMode&&process.env.TINYJAR_FAMILY_MODE==='dual'
  const allowed=event?.action==='account' ? accountMode||dual :
    !accountMode&&actions.has(event?.action)&&(event.action!=='invite'||event.role==='viewer')
  if(!allowed)return {error:'不支持该操作'}
  try{
    // 首次使用时账号文档尚不存在。仅缺文档按空值处理，其他错误仍中止事务。
    const result=await cloud.database({throwOnNotFound:false}).runTransaction(async t=>{
      const doc=k=>t.collection('tinyjar_private').doc(k)
      // 先读后写，事务内读到本次改动，拒绝客户端直接创建的文档。
      const changes=new Map()
      const response=await handle({
        async get(k){
          if(changes.has(k))return changes.get(k)
          const r=await doc(k).get()
          if(r.data===null)return null
          if(!r.data || typeof r.data!=='object'||Array.isArray(r.data)) throw Error('invalid document')
          if(Object.prototype.hasOwnProperty.call(r.data,'_openid'))throw Error('unexpected document owner')
          const {_id,...data}=r.data
          return data
        },
        set:async(k,data)=>{changes.set(k,data)},
        remove:async k=>{changes.set(k,null)}
      },APPID+':'+OPENID,event)
      for(const [k,data] of changes){
        if(data===null)await doc(k).remove()
        else await doc(k).set({data})
      }
      return response
    })
    delete result.notes
    return result
  }catch(err){return {error:err.userMessage||'服务暂不可用，请刷新确认结果'}}
}
