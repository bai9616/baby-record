const {chromium}=require('playwright-core'),fs=require('fs'),path=require('path')
;(async()=>{
const b=await chromium.launch({channel:'msedge',headless:true,args:['--disable-background-networking']})
try{
const p=await b.newPage({viewport:{width:1500,height:1300}})
await p.route(/^https?:/,r=>r.abort())
p.on('pageerror',e=>console.log(e.message))
await p.goto(require('url').pathToFileURL(path.resolve('preview/muse-ui-final.html')).href)
const report={}
for(const d of ['pm','17']){
await p.click('[data-device="'+d+'"]')
for(const name of ['time','record','mine']){
await p.click('#phone [data-page="'+name+'"]')
await p.waitForTimeout(450)
const phone=p.locator('#phone'),size=await phone.boundingBox(),key=d+'-'+name
console.log(key,size)
await p.screenshot({clip:{x:size.x+10,y:size.y+10,width:size.width-20,height:size.height-20},path:'.ai/screenshots/'+key+'.png'})
report[key]=await phone.locator('button:visible').evaluateAll(bs=>bs.map(x=>[x.innerText.slice(0,28),x.dataset]))
}}
fs.writeFileSync('.ai/screenshots/controls.json',JSON.stringify(report,null,2))
}finally{await b.close()}
})()
