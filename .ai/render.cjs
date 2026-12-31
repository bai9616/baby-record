const fs=require('fs'),vm=require('vm'),path=require('path'),{chromium}=require('playwright')
const c={window:{},console},read=p=>fs.readFileSync(p,'utf8')
vm.runInNewContext(read('../.tj-business-wxml.js'),c)
const storage=new Map(),app={}
global.getApp=()=>app
global.wx=new Proxy({getStorageSync:k=>structuredClone(storage.get(k)||''),setStorageSync:(k,v)=>storage.set(k,structuredClone(v)),getStorageInfoSync:()=>({keys:[...storage.keys()]}),getFileSystemManager:()=>({}),getAccountInfoSync:()=>({}),env:{USER_DATA_PATH:'mock'},createCanvasContext:()=>new Proxy({},{get:()=>()=>{}}),getSystemInfoSync:()=>({windowWidth:402}),cloud:{init(){},async callFunction(){throw Error('offline')}}},{get:(o,k)=>o[k]||(()=>{})})
let p;global.Page=x=>{p=x;p.setData=(d,cb)=>{Object.assign(p.data,d);cb?.()}}
const NativeDate=Date
const frozen=NativeDate.parse('2026-12-29T23:34:00+08:00')
global.Date=class extends NativeDate{
 constructor(...args){super(...(args.length?args:[frozen]))}
 static now(){return frozen}
}
const req=f=>require(path.resolve('miniprogram/'+f)),S=req('utils/store'),db=S.load(),now=Date.now()
db.stage='born';db.stop=3;db.baby={name:'陶陶',birth:'2026-10-01'}
const at=time=>Date.parse('2026-12-29T'+time+':00+08:00')
const sample=read('preview/muse-ui-final.html').split('\n').filter(l=>/id: "[fds]\d+", type: "(feed|diaper|sleep)", date: TODAY/.test(l))
db.records=sample.map(line=>{
 const value=k=>line.match(new RegExp(k+': "([^"]+)"'))?.[1]
 const type=value('type'),ts=at(value('time')),id=value('id'),kind=value('kind')
 if(type==='sleep')return {id,type,ts,startTs:ts,endTs:at(value('endTime')),minutes:(at(value('endTime'))-ts)/60000}
 if(type==='diaper')return {id,type,ts,kind:({'尿湿':'尿','便便':'便','混合':'混合'})[kind]}
 return {id,type,ts,kind,ml:Number(line.match(/amount: (\d+)/)[1])}
})
require('assert').equal(db.records.length,15)
db.sleepingStart=at('19:56')
db.vaccinePlan={ids:[],dates:{}}
S.save(db)
const mode=req('utils/accountMode')
Object.assign(mode,{enabled:true,dual:true})
const esc=x=>String(x??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('"','&quot;')
function html(x){if(!x?.tag)return esc(x)
 const a=x.attr||{},t=x.tag.slice(3),tag=({view:'div',text:'span',image:'img','scroll-view':'section',block:'div'})[t]||t
 if(tag==='img'&&a.src==='/images/tinyjar.png')return '<img width="112" height="112" src="data:image/png;base64,'+fs.readFileSync('miniprogram/images/tinyjar.png').toString('base64')+'">'
 return '<'+tag+' class="'+esc(a.class)+'" style="'+esc(a.style)+'">'+(x.children||[]).map(html).join('')+(t==='input'?esc(a.value||a.placeholder):'')+'</'+tag+'>'}
;(async()=>{
 const b=await chromium.launch({executablePath:process.env.CHROMIUM_PATH}),out='.ai/screenshots/business'
 fs.mkdirSync(out,{recursive:true})
 const muse=await b.newPage({viewport:{width:1100,height:1250}}),ui=await b.newPage()
 await muse.route('http**/*',r=>r.abort())
 const url=require('url').pathToFileURL(path.resolve('preview/muse-ui-final.html')).href
 const routes=['pages/journey/journey','pages/timeline/timeline','pages/me/me'],results=[]
 for(const name of routes){
 const k=name.split('/').pop(),ref=({journey:'time',timeline:'record',me:'mine',record:'recordEdit',legacy:'family'})[k]||k
 req(name)
 try{if(!['family','me','legacy','history'].includes(k)){p.onLoad?.({type:'feed',day:S.todayStr()});await p.onShow?.()}}catch(e){console.log(k,e.message)}
 if(k==='me')Object.assign(p.data,{profile:{avatar:'🌱',nickname:'爸爸的微信'},familyTitle:'陶陶的家庭',familyCount:2})
 if(k==='family')Object.assign(p.data,{family:{baby:'示例',member:'test',owner:true,manager:true,role:'owner',members:[]}})
 if(k==='timeline')Object.assign(p.data,{sharedMode:true,sharedView:{details:[],today:{}},sharedQueue:[],house:{write:true,baby:'陶陶'}})
 const base=structuredClone(p.data)
 const variants={
  journey:[['stages','[data-x2="rail-toggle"]',()=>p.toggleStages()],['calendar','[data-x2="view"]',()=>p.toggleCalendar()],['todo','[data-cal-add-todo]',()=>p.startTask()],['onboarding','',()=>{}]],
  me:[['account','[data-x="account"]',()=>p.toggleDetails()],['feedback','[data-action="向开发者反馈"]',()=>p.openFeedback()]],
  timeline:[...['diaper','sleep'].map(type=>[type,'[data-open-sheet="detail"][data-tab="'+type+'"]',()=>p.openDetail({currentTarget:{dataset:{type}}})]),['night','[data-night-pill]',()=>p.toggleNight()],['backfill','[data-open-sheet="backfill"]',()=>p.openLate()],['feed','[data-open-sheet="detail"][data-tab="feed"]',()=>p.openDetail({currentTarget:{dataset:{type:'feed'}}})]]
 }
 for(const [variant,selector,apply] of [[k,'',()=>{}],...variants[k]]){
 p.data=structuredClone(base)
 if(k==='timeline'&&['backfill','feed','diaper','sleep'].includes(variant))p.data.sharedMode=false
 const first=variant==='onboarding'
 apply()
 if(first)Object.assign(p.data,{first:true,needsFamily:false,resumeMessage:'',family:false,drafts:[],reports:[]})
 const label=variant, dest=first?'newUser':ref
 const tpl=html(c.$gwx('./'+name+'.wxml')(p.data,{},{}))
 const css=read('miniprogram/app.wxss')+read('miniprogram/'+name+'.wxss')
 for(const w of [402,440]){
 const h=w===402?874:956
 await ui.setViewportSize({width:w,height:h})
 await ui.setContent('<style>body{margin:0}section{overflow:auto;max-width:100%}page,navigator,picker{display:block}button{font:inherit;border:0}'+css.replace(/([ >,])view(?=[\s>.:,{])/g,'$1div').replace(/([ >,])text(?=[\s>.:,{])/g,'$1span').replace(/([\d.]+)rpx/g,(_,v)=>v*w/750+'px')+'</style>'+tpl)
 if(label==='backfill'){
   const tabs=await ui.locator('.backfillTabs .seg-btn').allTextContents()
   require('assert').deepEqual(tabs.map(t=>t.slice(0,2)),['喂奶','尿布','睡眠','身高','日记'])
 }
 if(label==='timeline')require('assert').match(await ui.locator('.metrics').innerText(),/11\s*小时\s*5\s*分钟/)
 if(['feed','diaper','sleep'].includes(label))require('assert').equal(await ui.locator('.categoryTabs>div').count(),3)
 await muse.goto(url+'?variant='+variant+'&page='+dest+'&device='+(w===402?'17':'pm')+'&night=0')
 await muse.locator('[data-device="'+(w===402?'17':'pm')+'"]').click()
 if(first)await muse.selectOption('#pageDir',dest,{timeout:2000})
 else await muse.click('#phone [data-page="'+dest+'"]')
 if(selector)await muse.locator('#phone '+selector).first().click({timeout:2500})
 await muse.waitForTimeout(320)
 const m=muse.locator('#phone')
 const r=await m.boundingBox()
 if(label==='journey'||label==='stages'){
   const assert=require('assert/strict')
   assert.equal(await ui.locator('.station:visible').count(),label==='stages'?6:0)
   assert.equal(await ui.locator('.stageTrigger:visible').count(),1)
   assert.equal(await ui.locator('.logIcon.icon-water').first().textContent({timeout:1500}),'💧')
 }
 const info=await ui.evaluate(()=>[document.body.scrollWidth,document.body.innerText.slice(0,130)])
 require('assert').equal(info[0],w,label+' overflow')
 results.push([label,w,...info,r?.width,(await m.innerText()).slice(0,100)])
 await ui.screenshot({path:out+'/'+w+label+'.jpg'})
 await muse.screenshot({clip:{x:r.x+10,y:r.y+10,width:w,height:h},path:out+'/'+w+label+'-m.jpg',timeout:3000})
 }
 }
 p.onHide?.()
 }
 fs.writeFileSync(out+'/report.json',JSON.stringify(results))
 await b.close();process.exit()
})().catch(e=>{console.error(e);process.exit(1)})
