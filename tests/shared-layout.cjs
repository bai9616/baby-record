// Chromium layout simulation for the original template's high-density rows.
const {chromium}=require('playwright')
const assert=require('node:assert/strict')
const read=f=>require('fs').readFileSync(__dirname+'/../miniprogram/'+f,'utf8')
// Retain all original 1.0.6 layout assertions after retiring its separate form.
const xml=require('fs').readFileSync(__dirname+'/family-106-layout.wxml','utf8')
const current=read('pages/timeline/timeline.wxml')
assert(!read('pages/timeline/shared.wxml').includes('id="shared-form"'))
for(const action of ['openLate','showMilkReview','editPresets','openBatchFromLate','openDetail','saveLate']){
  assert(current.includes('bindtap="'+action+'"'),action)
}
assert(!current.includes('bindtap="openBatch"'),'定稿禁止页底独立批量入口')
assert(current.indexOf('bindtap="openBatchFromLate"')>current.indexOf('wx:if="{{late}}"'),'批量补录保留在顶部补录弹窗')
assert(read('pages/timeline/timeline.js').includes('this.openBatch()'),'原批量功能仍可达')
const css=read('app.wxss')+read('pages/timeline/timeline.wxss')
const group=(cls,labels)=>'<div class="'+cls+'">'+labels.map((x,i)=>'<button class="'+(i===1?'chosen':'')+'">'+x+'</button>').join('')+'</div>'
const sub=xml.match(/<view class="subnav"[^>]*>([\s\S]*?)<\/view>/)[1]
const tabs=[...sub.matchAll(/>([^<>]+)<\/text>/g)].map(m=>m[1])
assert.deepEqual(tabs,['奶粉','亲喂','批量补录'])
const doses='<div class="wrap"><div class="card fast"><div class="seg doses">'+[130,90,120,150,180].map(x=>'<div class="seg-btn">'+x+'</div>').join('')+'</div></div></div>'
const html='<page>'+doses+'<div class="wrap coop"><div class="brand">记录 · 小样本</div>'+
 '<div class="card entrybox"><div class="formhead"><text>爸爸记录</text><picker>选补录时间 ﹀</picker></div>'+
 group('choices',['睡眠','喂奶','尿布'])+'<div class="subnav">'+tabs.map(t=>'<text>'+t+'</text>').join('')+'</div>'+
 group('choices amounts',[2000,120,150,180,210])+
 '<div class="amount"><input value="120"/><text>mL</text></div><button class="mainAction">确认记录</button>'+
 group('choices',['尿湿','便便','混合'])+'</div></div></page>'
async function test(){
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH})
 try{
   const page=await browser.newPage()
   for(const width of [320,375,390,402,414,440]){
     await page.setViewportSize({width,height:820})
     for(const scale of [1,1.4]){
       const style=css.replace(/(font-size:\s*)?([\d.]+)rpx/g,(_,font,n)=>(font||'')+n*width/750*(font?scale:1)+'px')
       await page.setContent('<style>body{margin:0} page,button{display:block}button,input{border:0;box-sizing:border-box;font:inherit}button{width:100%}input{background:transparent}'+style+'</style>'+html)
       const boxes=await page.evaluate(()=>[...document.querySelectorAll('.doses .seg-btn')].map(e=>{
         const {top,width}=e.getBoundingClientRect()
         return {top,width,overflow:e.scrollWidth>e.clientWidth+1}
       }))
       assert.equal(boxes.length,5)
       assert(boxes.every(b=>b.top===boxes[0].top&&Math.abs(b.width-boxes[0].width)<1&&!b.overflow),JSON.stringify(boxes))
       const bad=await page.evaluate(()=>[...document.querySelectorAll('button,.amount,.choices,.subnav,.formhead')].filter(x=>{
         const b=x.getBoundingClientRect()
         return b.right>innerWidth||b.left<0||x.scrollWidth>x.clientWidth+1||b.width<30||b.height<25
       }).map(x=>x.textContent))
       assert.deepEqual(bad,[],width+' / '+scale+': '+bad.join(','))
       if(width===375&&scale===1&&process.env.TJ_LAYOUT_PREVIEW)await page.screenshot({path:process.env.TJ_LAYOUT_PREVIEW})
     }
   }
   console.log('10 shared form row layout simulations OK')
 }finally{await browser.close()}
}
test().catch(err=>{console.error(err);process.exitCode=1})
