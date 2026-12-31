const assert=require('node:assert/strict')
const bytes=Uint8Array.from(require('node:fs').readFileSync(__dirname+'/metadata.jpg')).buffer
let data,page,selected,clicked
const copy=x=>x&&JSON.parse(JSON.stringify(x))
global.wx={
 getStorageSync(){return copy(data)},setStorageSync(k,x){data=copy(x)},
 getFileSystemManager:()=>({getFileInfo:o=>o.success({size:bytes.byteLength,digest:'sample'}),readFile:o=>o.success({data:bytes})}),
 showLoading(){},hideLoading(){},hideTabBar(){},showTabBar(){},pageScrollTo(){},showToast(){},
 chooseMessageFile:opts=>opts.success({tempFiles:[{path:"chat.jpg"}]}),
 chooseMedia:opts=>{selected=opts;return opts.success({tempFiles:[{tempFilePath:'sample'},{tempFilePath:'same'}]})},
 navigateTo:({url})=>clicked=url
}
global.Page=p=>{page=p;p.setData=o=>Object.assign(p.data,o)}
const R=require('../miniprogram/utils/route'),P=require('../miniprogram/utils/photo')
require('../miniprogram/pages/journey/journey')
const tap=dataset=>({currentTarget:{dataset}})
async function check(){
 assert.deepEqual(P.readMeta(bytes,'2026-12-19'),{date:'2025-10-27',time:'12:34',raw:'2025:10:27 12:34:56',offset:'',gps:'34.25000, 108.50000'})
 assert.deepEqual(P.readMeta(bytes.slice(0,20),'2026-12-19'),{})
 assert.equal(R.age('2024-03-01','2024-02-28'),'出生第 3 天')
 assert.equal(R.age('2024-02-28','2024-02-28'),'出生第 1 天')
 page.onShow()
 assert.equal(page.data.stop,-1)
 page.station(tap({i:3}))
 assert(page.data.birthday)
 page.birthChange({detail:{value:'2025-10-12'}});page.confirmBirth()
 assert.equal(page.data.stop,-1)
 for(const [field,value] of Object.entries({name:'样本',relation:'爸爸',mode:'formula'})){
   page.setupField(tap({field,value}))
 }
 page.confirmBirth()
 assert.equal(data.baby.name,'样本')
 assert.equal(data.caregiver,'爸爸')
 assert.equal(require('../miniprogram/utils/feeding').view(data,'local').mode,'formula')
 assert.equal(data.stop,3)
 assert.equal(page.data.actions.length,6)
 page.station(tap({i:2}));assert.equal(data.stop,3) // R-028 回看不改当前阶段
 assert.equal(page.data.stop,2)
 page.makeCurrent();assert.equal(data.stop,2) // 明确设为当前才持久化
 page.station(tap({i:3}));page.makeCurrent();assert.equal(data.stop,3)
 page.pickDay({detail:{value:'2026-10-01'}}) // R-029-01 今天不在婴儿期本站，先选合法日期
 page.add(tap({k:'feed'}));assert(clicked.includes('type=feed&day=2026-10-01'))
 page.chat()
 await new Promise(ok=>setImmediate(ok))
 assert.equal(page.data.drafts[0].path,'chat.jpg')
 page.cancel()
 page.pick()
 await new Promise(ok=>setImmediate(ok))
 assert.equal(page.data.drafts.length,1)
 assert.equal(page.data.skipped,1)
 assert(!page.data.drafts[0].keep)
 assert(!page.data.drafts[0].shared)
 Object.assign(page.data.drafts[0],{story:'sample story',shared:true,place:'secret'})
 page.data.drafts.push({...page.data.drafts[0],date:'2025-10-28',story:'hidden',shared:false,hash:'other'})
 P.savePixels=async (_,id)=>'/local/'+id
 await page.save()
 assert.equal(data.records.length,2)
 assert.equal(data.records[0].gps,'')
 data.records.push({type:'feed',ts:new Date('2025-10-27T12:00:00').getTime(),kind:'奶粉',ml:100})
 data.customVaccines.push({plan:'2025-10-28',name:'reminder'})
 page.draw()
 // R-045-T01 复审整改 P2：导入后落在选日详情，全部卡片互斥不渲染；回到全部恢复
 assert.equal(page.data.cards.length,0)
 assert.ok(page.data.selDetail&&page.data.selDetail.pics.length>=1)
 page.clearDay()
 // R-045-T01 生日当天归新阶段，婴儿期含出生和满月。
 assert.equal(page.data.cards.length,4)
 assert.deepEqual(page.data.cards.filter(c=>c.milestones.length).map(c=>c.date).sort(),
   ['2025-10-12','2025-11-12'])
 page.visit(4)
 assert(page.data.cards.some(c=>c.date==='2026-10-12'&&c.milestones.length))
 page.visit(3)
 assert(page.data.cards.some(c=>c.pics.length&&c.logs.length))
 assert(page.data.cards.some(c=>c.plans.length))
 page.switchRole()
 const view=JSON.stringify(page.data.cards)
 assert(view.includes('sample story')&&!/hidden|secret|奶粉|reminder|34.25000|12:34/.test(view))
 assert.equal(page.data.cards.length,1)
 assert.equal(page.data.cards[0].age,'') // R-045-T01 复审整改：家人卡片不带年龄（结合日期可反推生日）
 assert.ok(!/出生第|已满|2025-10-12/.test(JSON.stringify(page.data.cards)))
 page.switchRole()
 page.edit(tap({id:data.records[0].id}));page.data.drafts[0].date='2025-10-28';await page.save()
 assert.equal(page.data.selDetail.date,'2025-10-28') // 改日期后回看新拍摄日详情
 assert.equal(page.data.selDetail.pics.length,2)
 page.clearDay()
 assert(page.data.cards.some(c=>c.date==='2025-10-28'&&c.pics.length===2))
 const before=data.records.length
 const dated=path=>Uint8Array.from(Buffer.from(Buffer.from(bytes).toString('latin1')
   .replaceAll('2025:10:27 12:34:56',path==='late'?'2025:12:01 00:01:00':'2025:11:30 23:59:00'),'latin1')).buffer
 wx.getFileSystemManager=()=>({getFileInfo:o=>o.success({size:bytes.byteLength,digest:o.filePath}),
   readFile:o=>o.success({data:dated(o.filePath)})})
 wx.chooseMedia=o=>o.success({tempFiles:['late','early','late'].map(tempFilePath=>({tempFilePath}))})
 page.pick()
 await new Promise(ok=>setImmediate(ok))
 const imported=data.records.filter(x=>['early','late'].includes(x.photoHash))
 assert.equal(data.records.length,before+2)
 assert.deepEqual(imported.map(x=>x.photoDate+' '+x.photoTime).sort(),['2025-11-30 23:59','2025-12-01 00:01'])
 assert(imported.every(x=>!x.gps&&!x.family))
 assert.equal(page.data.drafts.length,0)
 const inspect=P.inspect
 P.inspect=async(...args)=>{
   const d=await inspect(...args)
   return d.path==='missing'?{...d,auto:false,ready:false,date:'',time:''}:d
 }
 wx.chooseMedia=o=>o.success({tempFiles:['missing','dated'].map(tempFilePath=>({tempFilePath}))})
 page.pick()
 await new Promise(ok=>setImmediate(ok))
 assert.equal(data.records.length,before+3)
 assert.equal(page.data.pendingCount,1)
 assert.deepEqual(page.data.drafts.map(d=>d.date),[''])
 console.log('PASS: date/GPS, damaged EXIF, age, stage, record link, duplicates, save, stage list, reminder, viewer privacy and regrouping')
}
check().catch(e=>{console.error(e);process.exitCode=1})

// 合并日期分组及里程碑时，预约只能在每种视图各渲染一次。
const journeyXml=require('node:fs').readFileSync(__dirname+'/../miniprogram/pages/journey/journey.wxml','utf8')
for(const key of ['card.plans','selDetail.plans','card.milestones','selDetail.milestones']){
 assert.equal(journeyXml.split('wx:for="{{'+key+'}}"').length-1,1,key)
}
