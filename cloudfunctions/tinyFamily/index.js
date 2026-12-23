const cloud=require('wx-server-sdk')
const {handle}=require('./core')
cloud.init({env:cloud.DYNAMIC_CURRENT_ENV})
// 1.0.4 仅开放本人同步和家人只读。旧留言留在原库，不返回客户端。
const actions=new Set(['startSleep','endSleep','archive','history','publishDay','withdrawDay','record','grant','create','join','status','invite','cancelInvite','approve','revoke','enable','disable','sync'])
exports.main=async(event)=>{
  const {OPENID,APPID}=cloud.getWXContext()
  if(!OPENID || !APPID || APPID!==(process.env.TINYJAR_APPID || 'wxf4075d878f3b5820')) return {error:'请先配置小程序身份'}
  if(!actions.has(event?.action)||(event.action==='invite'&&event.role!=='viewer'))return {error:'仅支持家庭只读共享'}
  try{
    const result=await cloud.database().runTransaction(async t=>{
      const doc=k=>t.collection('tinyjar_private').doc(k)
      return handle({
        async get(k){
          const r=await doc(k).get()
          if(!r.data)return null
          const {_id,...data}=r.data
          return data
        },
        set:(k,data)=>doc(k).set({data}),
        remove:k=>doc(k).remove()
      },APPID+':'+OPENID,event)
    })
    delete result.notes
    return result
  }catch(err){return {error:err.userMessage||'服务暂不可用，请刷新确认结果'}}
}