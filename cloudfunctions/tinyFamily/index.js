const cloud=require('wx-server-sdk')
const {handle}=require('./core')
cloud.init({env:cloud.DYNAMIC_CURRENT_ENV})
exports.main=async(event)=>{
  const {OPENID,APPID}=cloud.getWXContext()
  if(!OPENID || !APPID || APPID!==process.env.TINYJAR_APPID) return {error:'请先配置小程序身份'}
  try{
    return await cloud.database().runTransaction(async t=>{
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
  }catch(err){return {error:err.userMessage||'服务暂不可用，请刷新确认结果'}}
}