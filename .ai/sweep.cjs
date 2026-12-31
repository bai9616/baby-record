const {chromium}=require('playwright-core'),fs=require('fs')
;(async()=>{
const b=await chromium.launch({channel:'msedge',headless:true})
try{
const p=await b.newPage({viewport:{width:1500,height:1300}})
await p.route(/^https?:/,r=>r.abort())
const out=[]
for(const [k,buttons] of Object.entries(require('./screenshots/controls.json'))){
const [d,name]=k.split('-')
for(const [title,attrs] of buttons){
delete attrs.lastClick
const selector=Object.entries(attrs).map(([key,v])=>'[data-'+key.replace(/[A-Z]/g,m=>'-'+m.toLowerCase())+'="'+v+'"]').join('')
if(!selector||attrs.page)continue
try{
await p.goto(require('url').pathToFileURL(require('path').resolve('preview/muse-ui-final.html')).href+'?test='+out.length)
await p.click('[data-device="'+d+'"]')
await p.click('#phone [data-page="'+name+'"]')
const phone=p.locator('#phone'),before=await phone.innerText()
await phone.locator('button'+selector).filter({hasText:title.trim().split('\n')[0]}).first().click({timeout:1200})
await p.waitForTimeout(280)
const after=await phone.innerText()
out.push({k,title,selector,changed:after!==before,added:after.split('\n').filter(x=>!before.includes(x)).slice(0,16)})
}catch(e){out.push({k,title,selector,error:e.message.split('\n')[0]})}
fs.writeFileSync('.ai/screenshots/actions.json',JSON.stringify(out,null,2))
}}
}finally{await b.close()}
})()
