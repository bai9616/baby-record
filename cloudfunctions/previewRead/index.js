const {reader,verify,scope,hash}=require('./access')
const {iso,project}=require('./project')
const origin='http://127.0.0.1:8765'
const limits=new Map()
function allowed(key,n,now){
  if(limits.size>2048){
    for(const [k,v] of limits)if(v.at+60000<=now)limits.delete(k)
    if(limits.size>2048&&!limits.has(key))return false
  }
  let v=limits.get(key)
  if(!v||v.at+60000<=now)limits.set(key,v={at:now,count:0})
  return ++v.count<=n
}
async function serve(e,read,pf,now=Date.now()){
  const headers={'Cache-Control':'no-store','Content-Type':'application/json; charset=utf-8',Vary:'Origin'}
  function reply(statusCode,data){
    const code=({401:'unauthorized',429:'rate_limited',500:'server_error'})[statusCode]||'bad_request'
    return {statusCode,headers,isBase64Encoded:false,body:statusCode===204?'':JSON.stringify(data?{ok:true,data}:{ok:false,code,message:'请求未完成'})}
  }
  const h=Object.fromEntries(Object.entries(e.headers||{}).map(([k,v])=>[k.toLowerCase(),v]))
  if(h.origin!==origin)return reply(401)
  Object.assign(headers,{'Access-Control-Allow-Origin':origin,'Access-Control-Allow-Headers':'Authorization, Content-Type','Access-Control-Allow-Methods':'POST, OPTIONS'})
  if(e.httpMethod==='OPTIONS')return reply(204)
  if(e.httpMethod!=='POST')return reply(405)
  const ip=hash(String(e.requestContext?.identity?.sourceIp||e.requestContext?.sourceIp||'unknown'))
  if(!allowed('ip'+ip,30,now)||limits.get('fail'+ip)?.count>=5&&limits.get('fail'+ip).at+60000>now)return reply(429)
  const deny=()=>{allowed('fail'+ip,5,now);return reply(401)}
  if(!/^Bearer [a-f0-9]{64}$/.test(h.authorization||''))return deny()
  const digest=hash(h.authorization.slice(7))
  let body
  try{
    if(e.isBase64Encoded||Object.keys(e.queryStringParameters||{}).length||typeof e.body!=='string'||e.body.length>128)return reply(400)
    body=JSON.parse(e.body||'{}')
    if(!body||Array.isArray(body)||typeof body!=='object'||Object.keys(body).some(k=>k!=='date')||
      ('date' in body&&body.date!==iso(now).slice(0,10)))return reply(400)
  }catch(_){return reply(400)}
  try{
    const state=await read(async get=>{
      const t=await get('preview:current')
      if(!t||t.scope!==scope||t.digest!==digest||!Number.isSafeInteger(t.issued)||t.issued>now||
        t.expires!==t.issued+600000||t.expires<=now)return
      const s=await verify(get,t.owner,t.sessionHash,pf)
      if(s&&s.binding===t.binding&&s.g.id===t.gid)return s
    })
    if(!state)return deny()
    if(!allowed('token'+digest,10,now))return reply(429)
    return reply(200,project(state.g,state.m,now))
  }catch(_){return reply(500)}
}
exports.serve=serve
exports.main=async event=>serve(event,async cb=>{
  if(typeof globalThis.WritableStream==='undefined')Object.assign(globalThis,require('stream/web'))
    const cloud=require('wx-server-sdk')
  cloud.init({env:cloud.DYNAMIC_CURRENT_ENV})
  return cloud.database({throwOnNotFound:false}).runTransaction(t=>cb(reader(t)))
},process.env.PREVIEW_PF_HASH)
