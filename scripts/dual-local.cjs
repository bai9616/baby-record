// No real SDK, network database, local app storage or credentials.
const http=require('node:http'),fs=require('node:fs'),vm=require('node:vm')
const dir=__dirname+'/../cloudfunctions/tinyFamily/'
function service(){
 let db=new Map(),tail=Promise.resolve()
 const sdk={init(){},database:()=>({runTransaction:async fn=>{
   const copy=structuredClone(db)
   const result=await fn({collection:name=>{
     if(name!=='tinyjar_private')throw Error('unexpected collection')
     return {doc:k=>({get:async()=>({data:copy.get(k)??null}),set:async({data})=>copy.set(k,structuredClone(data)),remove:async()=>copy.delete(k)})}
   }})
   db=copy
   return result
 }})}
 const agents=['A','B'].map(id=>{
   const api={}
   const mock={...sdk,getWXContext:()=>({OPENID:'fixture-'+id,APPID:'test'})}
   vm.runInNewContext(fs.readFileSync(dir+'index.js','utf8'),{exports:api,process:{env:{TINYJAR_ACCOUNT_TEST:'1',TINYJAR_APPID:'test'}},require:k=>k==='wx-server-sdk'?mock:require(dir+'core')})
   return api
 })
 return (index,event)=>{
   const run=tail.then(()=>agents[index].main(event))
   tail=run.catch(()=>{})
   return run
 }
}
async function start(){
 const submit=service()
 const html=fs.readFileSync(__dirname+'/dual-local.html')
 const server=http.createServer(async(req,res)=>{
  const origin='http://127.0.0.1:'+server.address().port
  res.setHeader('Cache-Control','no-store')
  res.setHeader('Content-Security-Policy',"default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; connect-src 'self'; frame-ancestors 'none'")
  if(req.headers.host!==origin.slice(7))return res.writeHead(403).end()
  if(req.url==='/'&&req.method==='GET')return res.writeHead(200,{'Content-Type':'text/html;charset=utf-8'}).end(html)
  if(req.headers.origin!==origin||req.method!=='POST'||!/^\/[AB]$/.test(req.url))return res.writeHead(403).end()
  try{
    let body=''
    req.setEncoding('utf8')
    for await(const chunk of req){body+=chunk;if(body.length>8192)throw Error()}
    const result=await submit(req.url==='/A'?0:1,JSON.parse(body))
    res.writeHead(200,{'Content-Type':'application/json'}).end(JSON.stringify(result))
  }catch(_){res.writeHead(400).end()}
 })
 await new Promise((ok,fail)=>server.once('error',fail).listen(0,'127.0.0.1',ok))
 return server
}
module.exports={start}
if(require.main===module)start().then(s=>console.log('http://127.0.0.1:'+s.address().port))
