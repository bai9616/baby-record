const fs=require('fs'),vm=require('vm'),path=require('path'),{chromium}=require('playwright')
const c={window:{},console},read=p=>fs.readFileSync(p,'utf8')
vm.runInNewContext(read('../.tj-business-wxml.js'),c)
const storage=new Map(),app={}
global.getApp=()=>app
global.wx=new Proxy({getStorageSync:k=>structuredClone(storage.get(k)||''),setStorageSync:(k,v)=>storage.set(k,structuredClone(v)),getStorageInfoSync:()=>({keys:[...storage.keys()]}),getFileSystemManager:()=>({}),getAccountInfoSync:()=>({}),env:{USER_DATA_PATH:'mock'},createCanvasContext:()=>new Proxy({},{get:()=>()=>{}}),getSystemInfoSync:()=>({windowWidth:402}),cloud:{init(){},async callFunction(){throw Error('offline')}}},{get:(o,k)=>o[k]||(()=>{})})
let p;global.Page=x=>{p=x;p.setData=(d,cb)=>{Object.assign(p.data,d);cb?.()}}
const req=f=>require(path.resolve('miniprogram/'+f)),S=req('utils/store'),db=S.load(),now=Date.now()
db.stage='born';db.stop=3;db.baby={name:'示例',birth:S.fmtDay(now-80*86400000)};db.records=[{type:'growth',id:'g',ts:now-6000000,height:60,weight:6},{type:'feed',ts:now-600000,id:'f',ml:150,kind:'奶粉'},{type:'diaper',kind:'尿',ts:now-240000,id:'d'}];db.vaccinePlan={ids:['hepb1','mmr1'],dates:{}};S.save(db)
const mode=req('utils/accountMode')
Object.assign(mode,{enabled:true,dual:true})
const esc=x=>String(x??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('"','&quot;')
function html(x){if(!x?.tag)return esc(x)
 const a=x.attr||{},t=x.tag.slice(3),tag=({view:'div',text:'span',image:'img','scroll-view':'section',block:'div'})[t]||t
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
 if(k==='me')Object.assign(p.data,{profile:{avatar:'🌱',nickname:'测试'},familyTitle:'示例的家庭',familyCount:2})
 if(k==='family')Object.assign(p.data,{family:{baby:'示例',member:'test',owner:true,manager:true,role:'owner',members:[]}})
 if(k==='timeline')Object.assign(p.data,{sharedMode:true,sharedView:{details:[],today:{}},sharedQueue:[],house:{write:true,baby:'示例'}})
 for(const first of k==='journey'?[false,true]:[false]){
 if(first)Object.assign(p.data,{first:true,needsFamily:false,resumeMessage:'',family:false,drafts:[],reports:[]})
 const label=first?'onboarding':k, dest=first?'newUser':ref
 const tpl=html(c.$gwx('./'+name+'.wxml')(p.data,{},{}))
 const css=read('miniprogram/app.wxss')+read('miniprogram/'+name+'.wxss')
 for(const w of [402,440]){
 const h=w===402?874:956
 await ui.setViewportSize({width:w,height:h})
 await ui.setContent('<style>body{margin:0}section{overflow:auto;max-width:100%}page,navigator,picker{display:block}button{font:inherit;border:0}'+css.replace(/([\d.]+)rpx/g,(_,v)=>v*w/750+'px')+'</style>'+tpl)
 await muse.goto(url+'?page='+dest+'&device='+(w===402?'17':'pm')+'&night=0')
 await muse.locator('[data-device="'+(w===402?'17':'pm')+'"]').click()
 if(first)await muse.selectOption('#pageDir',dest,{timeout:2000})
 else await muse.click('#phone [data-page="'+dest+'"]')
 await muse.waitForTimeout(100)
 const m=muse.locator('#phone')
 const r=await m.boundingBox()
 const info=await ui.evaluate(()=>[document.body.scrollWidth,document.body.innerText.slice(0,35)])
 results.push([label,w,...info,r?.width,(await m.innerText()).slice(0,25)])
 await ui.screenshot({path:out+'/'+w+label+'.jpg'})
 await muse.screenshot({clip:{x:r.x+10,y:r.y+10,width:w,height:h},path:out+'/'+w+label+'-m.jpg',timeout:3000})
 }
 }
 p.onHide?.()
 }
 fs.writeFileSync(out+'/report.json',JSON.stringify(results))
 await b.close();process.exit()
})().catch(e=>{console.error(e);process.exit(1)})
