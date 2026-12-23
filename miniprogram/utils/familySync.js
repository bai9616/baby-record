const KEY='tinyjar-sharing-source-v1'
let initialized=false,running,again=false
function project(db,from,now){
  if(!Array.isArray(db.records))throw Error('记录读取失败')
  const valid=t=>Number.isSafeInteger(t)&&t>=from&&t<=now
  const rows=[]
  for(const r of db.records){
    const {type,kind}=r
    const ts=type==='sleep'?(r.startTs||r.ts):r.ts
    if(!valid(ts))continue
    if(type==='feed'&&['奶粉','母乳'].includes(kind)){
      const k=kind==='奶粉'?'ml':'minutes'
      const row={ts,type,kind}
      if(!(k==='ml'&&r.mlMissing)&&+r[k]>0)row[k]=+r[k]
      rows.push(row)
    }else if(type==='diaper'&&['尿','便','混合','尿+便'].includes(kind)){
      rows.push({ts,type,kind:kind==='尿+便'?'混合':kind})
    }else if(type==='sleep'){
      const minutes=r.endTs?Math.round((r.endTs-ts)/60000):+r.minutes
      if(minutes>=0&&(!r.endTs||r.endTs<=now))rows.push({type,ts,minutes})
    }
  }
  return {rows,sleeping:valid(db.sleepingStart)?db.sleepingStart:null}
}
function local(){
  const v=wx.getStorageSync(KEY)
  return typeof v==='string'&&/^[0-9a-f]{32}$/.test(v)?v:''
}
async function call(action,extra={}){
  let result
  try {
    if(!initialized){wx.cloud.init({env:'tinyjar-d8gjp06be73af6f64',traceUser:false});initialized=true}
    ;({result}=await wx.cloud.callFunction({name:'tinyFamily',data:{action,...extra}}))
  } catch (_) {
    throw Error('家庭服务暂时连不上，请稍后刷新')
  }
  if(!result||result.error)throw Error(result?.error||'无法连接家庭服务')
  return result
}
async function update(){
  const token=local()
  const status=await call('status',token?{token}:{})
  if(!token||status.role!=='admin'||!Number.isInteger(status.version)||local()!==token)return status
  const {from,version,serverTime}=status
  const daily=project(require('./store').load(),from,serverTime)
  return call('sync',{token,version,from,daily})
}
function refresh(){
  if(running){again=true;return running}
  running=(async()=>{
    let result
    do{again=false;result=await update()}while(again)
    return result
  })().finally(()=>{running=null})
  return running
}
function notify(){
  try{
    if(local())refresh().catch(()=>wx.showToast?.({title:'家庭同步失败，本机已保留',icon:'none'}))
  }catch(_){}
}
module.exports={KEY,call,refresh,notify,project,local}
