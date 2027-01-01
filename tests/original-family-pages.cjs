const assert=require('node:assert/strict')
const fs=require('node:fs')
const {handle}=require('../cloudfunctions/tinyFamily/core')
const db=new Map(),storage=new Map()
const tx={get:async k=>structuredClone(db.get(k)??null),set:async(k,v)=>db.set(k,structuredClone(v)),remove:async k=>db.delete(k)}
let p
global.Page=x=>{p=x;p.setData=(v,cb)=>{Object.assign(p.data,v);cb?.()}}
global.wx={pageScrollTo(){},hideLoading(){},getFileSystemManager:()=>({}),cloud:{init(){},callFunction:async({data})=>({result:await handle(tx,'fixture',data)})},
  getStorageInfoSync:()=>({keys:[...storage.keys()]}),getStorageSync:k=>storage.get(k),
  setStorageSync:(k,v)=>storage.set(k,v),showModal:o=>o.success({confirm:true})}
const root=process.env.TJ_PAGE_LAB?'../../.tj-phone-lab':'../miniprogram'
if(!process.env.TJ_PAGE_LAB)Object.assign(require(root+'/utils/accountMode'),{enabled:true,env:'fixture'})
const a=require(root+'/utils/session')
const wait=()=>new Promise(r=>setImmediate(r))
const event=dataset=>({currentTarget:{dataset}})
async function test(){
 const r=await a.call('register','',{confirm:true})
 a.set(r.session,r.profile.number)
 await a.request('create',{name:'A',confirm:true,startSharing:true,baby:'Sample',guardian:true})
 a.select(true)
 require(root+'/pages/timeline/timeline')
 p.onShow()
 await wait()
 assert(p.data.sharedMode&&p.data.house.write)
 p.chooseFeed(event({ml:120}))
 p.confirmFeed()
 await wait()
 assert.equal(p.data.summary.feedMl,120)
 p.chooseDiaper(event({kind:'尿'}))
 p.confirmDiaper()
 await wait()
 assert.equal(p.data.summary.diaperTotal,1)
 p.toggleSleep(event({action:'start'}))
 await wait()
 assert(p.data.sleeping)
 await new Promise(r=>setTimeout(r,20))
 p.toggleSleep(event({action:'end'}))
 await wait()
 assert(!p.data.sleeping)
 p.onHide()
 require(root+'/pages/journey/journey')
 p.onShow()
 await wait()
 p.toggleJar(event({panel:'growth'}))
 assert.equal(p.data.jarPanel,'growth')
 p.openGrowth(event({kind:'diary'}))
 p.growthInput({...event({k:'text'}),detail:{value:'sample'}})
 await p.saveGrowth()
 assert.match(p.data.growthDays[0].items[0].title,/sample/)
 p.openGrowth(event({kind:'growth'}))
 p.growthInput({...event({k:'height'}),detail:{value:'62'}})
 p.growthInput({...event({k:'weight'}),detail:{value:'12.1'}})
 await p.saveGrowth()
 const first=p.data.growthDays[0]
 assert.equal(first.items.length,2)
 assert.match(first.items[0].title,/62 cm · 12.1 kg/)
 p.toggleGrowthDay(event({day:first.day}))
 assert.equal(p.data.growthDays[0].open,false)
 p.toggleGrowthDay(event({day:first.day}))
 p.editGrowth(event({id:first.items[0].id}))
 p.growthInput({...event({k:'weight'}),detail:{value:'12'}})
 await p.saveGrowth()
 assert.match(p.data.growthDays[0].items[0].title,/62 cm · 12 kg/)
 p.pickDay({detail:{value:first.day}})
 assert.equal(p.data.selectedDay,first.day)
 p.clearDay()
 p.station(event({i:4}))
 assert.equal(p.data.growthList.length,0)
 p.station(event({i:3}))
 assert.equal(p.data.growthList.length,2)
 p.deleteGrowth(event({id:first.items[0].id}))
 assert.equal(p.data.pendingRemoval,true)
 p.undoRemoval()
 assert.equal(p.data.growthList.length,2)
 p.deleteGrowth(event({id:first.items[0].id}))
 await new Promise(resolve=>setTimeout(resolve,5100))
 await wait()
 assert.equal(p.data.growthList.length,1)
 const jpeg=fs.readFileSync(__dirname+'/metadata.jpg').toString('latin1')
 const files=['a','b'].map((key,i)=>Buffer.from(jpeg.replaceAll('2025:10:27 12:34:56',i?'2025:10:28 09:30:00':'2025:10:27 12:00:00'),'latin1'))
 wx.getImageInfo=o=>o.success({width:300,height:200})
 wx.getFileSystemManager=()=>({
   getFileInfo:o=>o.success({digest:o.filePath,size:jpeg.length}),
   readFile:o=>o.success({data:Uint8Array.from(files[+o.filePath].subarray(o.position,o.position+o.length)).buffer})
 })
 wx.chooseMedia=async o=>{
   assert.deepEqual(o.sizeType,['original'])
   await o.success({tempFiles:files.map((f,i)=>({tempFilePath:String(i),size:f.length}))})
   o.complete()
 }
 wx.showLoading=wx.showToast=()=>{}
 wx.createSelectorQuery=()=>({in(){return this},select(){return this},fields(){return this},
   exec(cb){cb([{node:{createImage:()=>({set src(v){this.width=200;this.height=150;this.onload()}}),
   getContext:()=>({drawImage(){}}),toDataURL:()=> 'data:image/jpeg;base64,/9j/AA=='}}])}})
 wx.showModal=()=>assert.fail('选图后不应弹窗发布')
 await p.pick()
 await wait()
 assert.equal(p.data.drafts.length,2)
 p.cancel()
 assert.equal(p.data.drafts.length,0)
 wx.chooseMessageFile=o=>{o.success({tempFiles:[{path:'1',size:files[1].length}]});o.complete()}
 p.file()
 await wait()
 assert.equal(p.data.drafts.length,1)
 assert.equal(p.data.drafts[0].time,'09:30')
 Object.assign(p.data.drafts[0],{date:'',time:'',ready:false,story:'保留草稿',path:'album.jpg'})
 const lab=p.data.albumLab
 const paste=value=>p.shortcutTime({...event({i:0}),detail:{value}})
 p.data.albumLab=false
 paste('2025-10-28 09:30')
 assert.equal(p.data.drafts[0].date,'')
 p.data.albumLab=true
 for(const invalid of ['2025-02-30 09:30','2099-01-01 08:00','2025-10-28 09:30\n2025-10-28 09:31','2025-10-28 24:00']){
   paste(invalid)
   assert.equal(p.data.drafts[0].date,'')
 }
 paste('2025-10-28 09:30')
 paste('2025-10-28 10:30')
 const candidate=p.data.drafts[0]
 assert.deepEqual([candidate.date,candidate.time,candidate.ready,candidate.story],['2025-10-28','09:30',false,'保留草稿'])
 Object.assign(candidate,{date:'',time:''})
 p.data.albumLab=lab
 p.fillOriginalTime(event({i:0}))
 await wait()
 const draft=p.data.drafts[0]
 assert.deepEqual([draft.date,draft.time,draft.path,draft.story,draft.ready],
   ['2025-10-28','09:30','album.jpg','保留草稿',false])
 p.accept(event({i:0}))
 assert.equal(p.data.drafts[0].ready,true)
 assert.equal((await a.request('moments',{scope:p.albumState.scope})).posts.filter(x=>x.photo).length,0)
 p.cancel()
 // iOS image-only picker, native conversion after decode failure, then
 // a JPEG still above the service limit until the canvas is resized.
 wx.getDeviceInfo=()=>({platform:'ios'})
 wx.chooseImage=async o=>{
   assert.deepEqual(o.sizeType,['original'])
   await o.success({tempFiles:files.map((f,i)=>({path:String(i),size:f.length}))})
   o.complete()
 }
 let conversions=0,shrinks=0
 wx.compressImage=o=>{conversions++;o.success({tempFilePath:'converted'})}
 const query=wx.createSelectorQuery
 wx.createSelectorQuery=()=>({...query(),exec(cb){cb([{node:{
   createImage:()=>({set src(v){if(v==='0')return this.onerror();this.width=2400;this.height=1800;this.onload()}}),
   getContext:()=>({drawImage(){}}),
   toDataURL(){if(this.width>480)return 'data:image/jpeg;base64,/9j/'+ 'A'.repeat(96000)
     shrinks++;return 'data:image/jpeg;base64,/9j/AA=='}
 }}])}})
 await p.pick()
 await wait()
 assert.equal(p.data.drafts.length,2)
 const set=p.setData
 p.setData=v=>{
   assert.deepEqual(Object.keys(v),['drafts[0].story'])
   p.data.drafts[0].story=v['drafts[0].story']
 }
 p.change({...event({i:0,k:'story'}),detail:{value:'测试说明'}})
 p.setData=set
 assert.equal(p.data.drafts[1].story,'')
 await p.save()
 const photos=(await a.request('moments',{scope:p.albumState.scope})).posts.filter(x=>x.photo)
 assert.ok(photos.some(x=>x.text==='测试说明'))
 assert.equal(conversions,1)
 assert.equal(shrinks,2)
 assert.deepEqual(photos.map(x=>x.time).sort(),['09:30','12:00'])
 assert.deepEqual(photos.map(x=>x.day).sort(),['2025-10-27','2025-10-28'])
 assert.equal(p.data.drafts.length,0)
 assert(!storage.has('baby-record-v1'))
 p.onHide()
 assert.deepEqual(p.data.cards,[])
 const read=name=>fs.readFileSync(__dirname+'/'+root+'/pages/'+name+'/'+name+'.wxml','utf8')
 assert.match(read('timeline'),/class="quickStack"/)
 assert.match(read('journey'),/wx:for="{{cards}}"/)
 console.log('PASS original page controls feed, diaper, sleep, journey; local storage untouched')
}
test().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>p?.onHide())
