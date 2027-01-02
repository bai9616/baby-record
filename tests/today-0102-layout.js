const fs=require('fs'),vm=require('vm'),cp=require('child_process'),assert=require('assert/strict')
const prefix='miniprogram/pages/timeline/timeline.',out='../.tj-test111-evidence/'
fs.mkdirSync(out,{recursive:true})
const old=ext=>cp.execFileSync('git',['show',(process.env.TINYJAR_LAYOUT_BASELINE||'b28cd8ff')+':'+prefix+ext],{encoding:'utf8'})
fs.writeFileSync(out+'old.wxml',old('wxml'))
fs.writeFileSync(out+'shared.wxml',fs.readFileSync('miniprogram/pages/timeline/shared.wxml'))
function renderer(src,file){
 let ctx={window:{},console}
 vm.runInNewContext(src,ctx)
 return ctx.$gwx(file)
}
const before=renderer(cp.execFileSync(process.env.WCC_PATH||'wcc',['./old.wxml','./shared.wxml'],{cwd:out,encoding:'utf8',maxBuffer:1e7}),'./old.wxml')
const after=renderer(fs.readFileSync('../.tj-test111-wxml.js','utf8'),'./pages/timeline/timeline.wxml')
function html(n){
 if(!n?.tag)return typeof n==='string'||typeof n==='number'?String(n):(n?.children||[]).map(html).join('')
 const tag=n.tag.replace(/^wx-/,'')
 return '<'+tag+' class="'+(n.attr?.class||'')+'" style="'+(n.attr?.style||'')+'">'+n.children.map(html).join('')+'</'+tag+'>'
}
async function run(){
 const browser=await require('playwright').chromium.launch({executablePath:process.env.CHROMIUM_PATH})
 try{
 for(const width of [402,440]){
 const p=await browser.newPage({viewport:{width,height:width===402?874:956}})
 let base
 for(const n of [-1,0,1,2,3,4]){
 const data={night:n===4,isToday:true,summary:{feedMl:780,diaperTotal:8,sleepMin:745},sleepToday:'12 小时 25 分',lastFeed:'15:30',lastDiaperText:'16:10',lastSleepText:'15:00',sup:{last:"17:00 · AD 1粒",active:n>0,daySummary:'维生素 AD 已吃 · D3 未吃',tiles:Array.from({length:Math.max(0,n)},(_,i)=>({name:'样本'+i,status:'今天该吃'}))}}
 const css=(fs.readFileSync('miniprogram/app.wxss','utf8')+'\n'+(n<0?old('wxss'):fs.readFileSync(prefix+'wxss','utf8'))).replace(/([\d.]+)rpx/g,(_,v)=>v*width/750+'px')
 await p.setContent('<style>body{margin:0}view,page,scroll-view,block{display:block}'+css+'</style>'+html((n<0?before:after)(data,{},{})))
 const result=await p.evaluate(()=>{
 const rect=s=>Array.from(document.querySelectorAll(s),e=>[e.offsetWidth,e.offsetHeight,e.scrollWidth])
 return [rect('.overview'),rect('.metrics'),rect('.matrix>view'),rect('.lemonTile')]
 })
 if(n<0)base=result[1][0][1]
 assert.equal(result[1].at(-1)[1],base)
 if(n>=0)assert.equal(result[2].length,n?4:3)
 assert.ok(result[2].every(r=>r[0]===r[2]))
 if(n===1||n===4)assert.equal(result[3].at(-1)[0],result[3].reduce((m,v)=>Math.max(m,v[0]),0))
 console.log(width,n,result[1].at(-1),result[3].map(x=>x[0]))
 await p.screenshot({path:out+width+'-'+n+'.png'})
 }
 const journey=renderer(fs.readFileSync('../.tj-test111-wxml.js','utf8'),'./pages/journey/journey.wxml')
 for(const stop of [0,1,2]){
 for(const calendar of [false,true,false]){
 const css=(fs.readFileSync('miniprogram/app.wxss','utf8')+'\n'+fs.readFileSync('miniprogram/pages/journey/journey.wxss','utf8')).replace(/([\d.]+)rpx/g,(_,v)=>v*width/750+'px')
 await p.setContent('<style>body{margin:0}view,page,scroll-view,block,navigator{display:block}'+css+'</style>'+html(journey({stop,calendar,drafts:[],reports:[]},{},{})))
 const row=await p.evaluate(()=>{
 const e=document.querySelector('.museTools')
 if(!e)return null
 const items=Array.from(e.children)
 return {text:e.textContent.trim(),selected:e.querySelectorAll('.selected').length,clear:items.filter(x=>!x.classList.contains('selected')).every(x=>getComputedStyle(x).backgroundColor==='rgba(0, 0, 0, 0)'&&getComputedStyle(x).borderLeftWidth==='0px'),gap:Math.round(e.getBoundingClientRect().right-items.at(-1).getBoundingClientRect().right)}
 })
 assert.deepEqual(row,{text:'📷📋🌿'+['','🩺','💉'][stop]+'📅',selected:+calendar,clear:true,gap:0})
 if(stop===2)await p.locator('.museTools').screenshot({path:out+width+'-journey-'+calendar+'.png'})
 }
 }
 console.log('PASS journey',width)
 }
 }finally{await browser.close()}
}
run().catch(e=>{console.error(e);process.exitCode=1})