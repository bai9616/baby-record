// 第五轮集中收尾专项（虚构数据，两分支同文件）：
// P1 保存入口防重复提交（日记/喂奶/尿布/生长/胎动/睡眠/疫苗/提醒/照片/恢复）、
// P1 第39项 XMP 完整时间（Z/正负偏移/毫秒）与时区全过程、
// P2 照片编辑草稿基线缺失禁止覆盖。旧版复现：日记连点 2 份 copy/2 条/2 次
// navigateBack；XMP 2026-06-01T16:30:00Z 截断为 6月1日16:30；无基线草稿覆盖对方。
const assert=require('node:assert/strict')
const fs=require('node:fs')
const copy=x=>x&&JSON.parse(JSON.stringify(x))
let store,extra={},toasts=[],modals=[],modalCb=null,clip='',copyCbs=[],unlinked=[],
  navBack=0,saveFail=false,files={}
global.wx={
 getStorageSync:k=>copy(k==='baby-record-v1'?store:extra[k]),
 setStorageSync:(k,x)=>{if(saveFail&&k==='baby-record-v1')throw new Error('disk');if(k==='baby-record-v1')store=copy(x);else extra[k]=copy(x)},
 removeStorageSync:k=>{delete extra[k]},
 getStorageInfoSync:()=>({keys:['baby-record-v1',...Object.keys(extra)]}),
 getFileSystemManager:()=>({mkdirSync(){},
   copyFile(o){copyCbs.push(o)},
   unlink(o){unlinked.push(o.filePath);o.success&&o.success()},
   access(o){o.success&&o.success()},
   getFileInfo(o){const f=files[o.filePath];f?o.success({size:f.length,digest:'h-'+o.filePath}):o.fail({errMsg:'no'})},
   stat(o){const f=files[o.path];f?o.success({stats:{size:f.length}}):o.fail({errMsg:'no'})},
   readFile(o){const f=files[o.filePath];if(!f)return o.fail({errMsg:'no'})
     const s=f.subarray(o.position||0,(o.position||0)+(o.length||f.length))
     o.success({data:s.buffer.slice(s.byteOffset,s.byteOffset+s.length)})}}),
 env:{USER_DATA_PATH:'/test'},
 showToast:o=>toasts.push(o.title),
 showModal:o=>{modals.push(o);modalCb=o},
 showLoading(){},hideLoading(){},pageScrollTo(){},navigateBack(){navBack++},
 hideShareMenu(){},hideTabBar(){},showTabBar(){},setNavigationBarTitle(){},
 getClipboardData:o=>o.success({data:clip}),
 setClipboardData:o=>o.success&&o.success(),
 getImageInfo:o=>o.success({width:10,height:10})
}
global.getApp=()=>({})
let page
global.Page=p=>{page=p;p.data=copy(p.data);p.setData=function(o){Object.assign(this.data,o)}}
const tick=()=>new Promise(r=>setImmediate(r))
const baseDb=records=>({baby:{name:'虚构',birth:'2026-10-12'},stage:'born',stop:3,
 records:records||[],vaccines:{},customVaccines:[],checkupsDone:{},reminders:[],
 reminderDone:{},suggestionOff:{},folic:{},checklist:{},vaccinePlan:{ids:[],dates:{}}})
function loadPage(path){delete require.cache[require.resolve(path)];require(path);return page}
function recordPage(type,extraData){
 store=baseDb();navBack=0;copyCbs=[];toasts=[]
 const p=loadPage('../miniprogram/pages/record/record.js')
 p.onLoad({type,day:'2026-12-19'})
 Object.assign(p.data,{date:'2026-12-19',time:'10:00',browseStop:-1},extraData||{})
 return p
}
async function main(){
 // ===== P1-1 带照片日记：连续点击 + 异步处理中再次点击 + 成功只返回一次 =====
 let p=recordPage('note',{text:'日记',note:'',tempPhoto:'/tmp/x.jpg'})
 let a=p.submit(),b=p.submit();await tick()
 let c=p.submit() // 图片保存处理中第三次点击
 assert.equal(copyCbs.length,1,'连点只保存一次图片')
 copyCbs[0].success();await Promise.all([a,b,c])
 assert.equal(store.records.filter(r=>r.type==='note').length,1,'连点只写一条日记')
 assert.equal(navBack,1,'成功只 navigateBack 一次')
 await p.submit() // 成功后（返回动画期间）再点仍忽略
 assert.equal(store.records.length,1);assert.equal(navBack,1)
 // 照片保存失败降级纯文字：仍只一条、只返回一次
 p=recordPage('note',{text:'日记',note:'',tempPhoto:'/tmp/x.jpg'})
 a=p.submit();b=p.submit();await tick();copyCbs[0].fail({errMsg:'io'});await Promise.all([a,b])
 assert.equal(store.records.filter(r=>r.type==='note'&&!r.photoPath).length,1,'失败降级只写一条')
 assert.equal(navBack,1)
 // 写库失败释放锁：输入保留，失败后可重试且只成功一次
 p=recordPage('note',{text:'日记',note:'',tempPhoto:'/tmp/x.jpg'})
 saveFail=true;a=p.submit();await tick();copyCbs[0].success();await a;saveFail=false
 assert.equal(store.records.length,0,'写库失败不落库');assert.equal(navBack,0)
 a=p.submit();b=p.submit();await tick();copyCbs[1].success();await Promise.all([a,b])
 assert.equal(store.records.filter(r=>r.type==='note').length,1,'失败释放后重试只写一条')
 assert.equal(navBack,1)
 // 超时：15s 未完成按纯文字保存一次；迟到成功副本清理；之后再点不重复
 p=recordPage('note',{text:'日记',note:'',tempPhoto:'/tmp/x.jpg'})
 const realST=setTimeout;let timeoutFn=null
 global.setTimeout=(fn,ms,...rest)=>ms===15000?(timeoutFn=fn,999):realST(fn,ms,...rest)
 try{
   a=p.submit();b=p.submit();await tick()
   assert.equal(copyCbs.length,1);assert.ok(timeoutFn,'已挂 15s 超时')
   timeoutFn();await Promise.all([a,b])
 }finally{global.setTimeout=realST}
 assert.equal(store.records.filter(r=>r.type==='note').length,1,'超时只写一条文字日记')
 assert.equal(navBack,1,'超时成功只返回一次')
 unlinked=[];copyCbs[0].success();await tick();await tick()
 assert.equal(unlinked.length,1,'超时迟到副本被清理')
 await p.submit();assert.equal(store.records.length,1,'超时保存后连点不重复')
 // 超时 + 写库失败：释放锁可重试
 p=recordPage('note',{text:'日记',note:'',tempPhoto:'/tmp/x.jpg'})
 global.setTimeout=(fn,ms,...rest)=>ms===15000?(timeoutFn=fn,999):realST(fn,ms,...rest)
 saveFail=true
 try{a=p.submit();await tick();timeoutFn();await a}finally{global.setTimeout=realST;saveFail=false}
 assert.equal(store.records.length,0,'超时且写库失败不落库')
 a=p.submit();await tick();copyCbs[1].success();await a
 assert.equal(store.records.filter(r=>r.type==='note').length,1,'超时失败后重试成功一次')

 // ===== P1-2 其余记录入口逐个连点 =====
 const syncCases=[
  ['note',{text:'纯文字日记',note:''},'note'],
  ['feed',{feedKind:'奶粉',ml:90,minutes:0,food:'',note:''},'feed'],
  ['diaper',{diaperKind:'尿',note:''},'diaper'],
  ['growth',{height:'62.5',weight:'6.1',note:''},'growth'],
  ['kick',{kickCount:10},'kick'],
  ['checkup',{item:'虚构产检',text:'',note:''},'checkup'],
  ['period',{note:''},'period'],
 ]
 for(const [type,data,recType] of syncCases){
   p=recordPage(type,data)
   if(type==='feed')require('../miniprogram/utils/feeding').configure(store,'local','born','formula')
   await Promise.all([p.submit(),p.submit(),p.submit()])
   assert.equal(store.records.filter(r=>r.type===recType).length,1,type+' 连点只写一条')
   assert.equal(navBack,1,type+' 只返回一次')
 }
 // 睡眠：重叠确认弹窗处理中连点只弹一次、只写一条
 store=baseDb([{id:'s0',type:'sleep',ts:1,startTs:new Date('2026-12-19T10:30:00').getTime(),
   endTs:new Date('2026-12-19T11:30:00').getTime(),minutes:60,note:''}])
 navBack=0;modals=[]
 p=loadPage('../miniprogram/pages/record/record.js');p.onLoad({type:'sleep',day:'2026-12-19'})
 Object.assign(p.data,{startDate:'2026-12-19',startTime:'10:00',endDate:'2026-12-19',endTime:'11:00',note:'',browseStop:-1})
 a=p.submit();b=p.submit();await tick()
 assert.equal(modals.length,1,'睡眠确认弹窗只弹一次')
 modalCb.success({confirm:true});await Promise.all([a,b])
 assert.equal(store.records.filter(r=>r.type==='sleep').length,2,'睡眠连点只新增一条')
 assert.equal(navBack,1)
 // 校验失败释放：生长空填不锁，补填后可保存
 p=recordPage('growth',{height:'',weight:'',note:''})
 await p.submit();assert.equal(store.records.length,0)
 Object.assign(p.data,{height:'62.5'});await p.submit()
 assert.equal(store.records.length,1,'校验失败释放后可重试')
 // 同步写库失败释放：尿布失败后重试只一条
 p=recordPage('diaper',{diaperKind:'便',note:''})
 saveFail=true;await p.submit();saveFail=false
 assert.equal(store.records.length,0)
 await Promise.all([p.submit(),p.submit()])
 assert.equal(store.records.length,1,'写失败释放后重试只一条');assert.equal(navBack,1)

 // 提醒：连点只一条；失败释放重试
 store=baseDb();toasts=[]
 let tp=loadPage('../miniprogram/pages/timeline/timeline.js')
 tp.addReminder();tp.setData({newTitle:'虚构提醒',newTime:'08:30'})
 tp.saveReminder();tp.saveReminder()
 assert.equal(store.reminders.length,1,'提醒连点只新增一条')
 tp.addReminder();tp.setData({newTitle:'第二条',newTime:'09:00'})
 saveFail=true;tp.saveReminder();saveFail=false
 assert.equal(store.reminders.length,1,'提醒写失败不新增')
 tp.saveReminder();tp.saveReminder()
 assert.equal(store.reminders.length,2,'提醒失败释放后重试只一条')

 // 疫苗：自定义连点只一条；校验释放；方案弹窗连点只弹一次、取消释放
 store=baseDb();modals=[]
 let vp=loadPage('../miniprogram/pages/vaccine/vaccine.js')
 vp.tapCustom({currentTarget:{dataset:{}}})
 vp.setData({editing:{kind:'custom',id:'',name:'虚构苗',plan:'2026-12-20',date:'',note:''}})
 vp.saveEdit();vp.saveEdit()
 assert.equal(store.customVaccines.length,1,'自定义疫苗连点只新增一条')
 vp.tapCustom({currentTarget:{dataset:{}}})
 vp.setData({editing:{kind:'custom',id:'',name:'',plan:'',date:'',note:''}})
 vp.saveEdit();assert.equal(store.customVaccines.length,1,'空名不保存')
 vp.setData({editing:{kind:'custom',id:'',name:'第二苗',plan:'',date:'',note:''}})
 vp.saveEdit();assert.equal(store.customVaccines.length,2,'校验失败释放后可保存')
 vp.choose()
 vp.data.options=vp.data.options.map(o=>({...o,checked:o.id==='opt_five'}))
 modals=[];vp.savePlan();vp.savePlan()
 assert.equal(modals.length,1,'方案确认弹窗只弹一次')
 modalCb.success({confirm:false}) // 取消释放
 vp.savePlan();assert.equal(modals.length,2,'取消后可再次保存方案')
 modalCb.success({confirm:true})
 assert.deepEqual(store.vaccinePlan.ids,['opt_five'],'方案只提交一次')

 // 照片（时光页）：保存处理中连点只处理一次；删除确认连点只弹一次、取消释放
 const P=require('../miniprogram/utils/photo.js')
 let pixelCalls=0
 P.savePixels=async path=>{pixelCalls++;await tick();return '/test/photos/'+path+'.jpg'}
 store=baseDb()
 let jp=loadPage('../miniprogram/pages/journey/journey.js');jp.data.family=false;jp.busy=false
 jp.updateDrafts([{path:'a',date:'2026-12-01',time:'10:00',ready:true,hash:'ha',rawTime:'',tzOffset:'',place:'',gps:'',keep:false,shared:false,story:''}],[])
 await Promise.all([jp.save(),jp.save(),jp.save()])
 assert.equal(pixelCalls,1,'照片保存连点只处理一次')
 assert.equal(store.records.filter(r=>r.type==='photo').length,1,'照片只入库一张')
 const photoId=store.records[0].id
 jp.edit({currentTarget:{dataset:{id:photoId}}})
 modals=[];jp.deletePhoto();jp.deletePhoto()
 assert.equal(modals.length,1,'删除确认只弹一次')
 modalCb.success({confirm:false})
 jp.deletePhoto();assert.equal(modals.length,2,'取消删除后可再次删除')
 modalCb.success({confirm:false})

 // 恢复：连点只弹一次覆盖确认；取消释放可再导入
 store=baseDb();modals=[]
 clip=JSON.stringify({db:baseDb(),photos:{},meta:{version:1}})
 let sp=loadPage('../miniprogram/pages/settings/settings.js')
 sp.importData();sp.importData();await tick();await tick()
 assert.equal(modals.length,1,'恢复确认只弹一次')
 modalCb.success({confirm:false});await tick();await tick()
 sp.importData();await tick();await tick()
 assert.equal(modals.length,2,'取消恢复后可再次导入')
 modalCb.success({confirm:false});await tick()

 // ===== P1-4/5/6 第39项 XMP 完整时间与时区全过程 =====
 const st=P.stamp
 const xmpMeta=raw=>{
   const buf=Buffer.from('xmp:DateTimeOriginal="'+raw+'" ')
   return P.readMeta(buf.buffer.slice(buf.byteOffset,buf.byteOffset+buf.length),'2026-12-19')
 }
 // 6 指定样本：UTC 16:30 -> 北京时间次日 00:30
 assert.deepEqual([xmpMeta('2026-06-01T16:30:00Z').date,xmpMeta('2026-06-01T16:30:00Z').time],
   ['2026-06-02','00:30'],'XMP Z 归档北京时间 6月2日00:30')
 assert.equal(xmpMeta('2026-06-01T16:30:00Z').raw,'2026-06-01T16:30:00Z','原始时间完整保留含 Z')
 assert.equal(xmpMeta('2026-06-01T16:30:00Z').offset,'+08:00','Z 未知拍摄时区默认北京时间')
 const tzCases=[
  // [raw, date, time, offset] 明确偏移保留拍摄当地日期/时间
  ['2026-01-01T00:30:00+14:00','2026-01-01','00:30','+14:00'], // 跨年正偏移
  ['2025-12-31T23:30:00-07:00','2025-12-31','23:30','-07:00'], // 跨年负偏移
  ['2026-03-01T00:10:00+08:00','2026-03-01','00:10','+08:00'], // 跨月
  ['2026-06-01T16:30:00.500Z','2026-06-02','00:30','+08:00'],  // 毫秒+Z
  ['2026-06-01T10:00:00.123+09:00','2026-06-01','10:00','+09:00'], // 毫秒+偏移
  ['2025-12-31T16:30:00Z','2026-01-01','00:30','+08:00'],      // Z 跨年
  ['2026-01-31T16:30:00Z','2026-02-01','00:30','+08:00'],      // Z 跨月
  ['2026-06-01T02:00:00-05:00','2026-06-01','02:00','-05:00'], // 海外负偏移
  ['2026-06-01T16:00:00Z','2026-06-02','00:00','+08:00'],      // 北京时间零点
 ]
 for(const [raw,date,time,offset] of tzCases){
   const m=xmpMeta(raw)
   assert.deepEqual([m.date,m.time,m.offset,m.raw],[date,time,offset,raw],'XMP '+raw)
   assert.deepEqual([st(raw,'2026-12-19').date,st(raw,'2026-12-19').time],[date,time],'stamp '+raw)
 }
 assert.equal(st('2026-06-01T16:30:00Z','2026-12-19','-05:00').date,'2026-06-01','Z 已知海外拍摄时区优先')
 assert.equal(st('2026-06-01T16:30:00+99:99','2026-12-19'),null,'非法偏移拒绝')
 assert.equal(xmpMeta('2026-02-30T10:00:00Z').date,undefined,'XMP 非法日期不滚月')
 assert.equal(st('2026-12-19T17:00:00Z','2026-12-19'),null,'Z 换算后未来日期拒绝')
 assert.equal(st('2026:06:01 10:00:00','2026-12-19').date,'2026-06-01','EXIF 无偏移墙钟')
 // EXIF 原图样本（metadata.jpg 2025:10:27 12:34:56）+ EXIF OffsetTimeOriginal 已知时区重算 XMP Z
 const metaJpg=fs.readFileSync(__dirname+'/metadata.jpg')
 const exif=P.readMeta(metaJpg.buffer.slice(metaJpg.byteOffset,metaJpg.byteOffset+metaJpg.length),'2026-12-19')
 assert.deepEqual([exif.date,exif.time],['2025-10-27','12:34'],'EXIF 拍摄时间')
 // 最小 TIFF：仅 OffsetTimeOriginal=+09:00，XMP Z 在其后
 const tiff=Buffer.alloc(64)
 tiff.write('II*\0','binary');tiff.writeUInt32LE(8,4)
 tiff.writeUInt16LE(1,8);tiff.writeUInt16LE(0x8769,10);tiff.writeUInt16LE(4,12)
 tiff.writeUInt32LE(1,14);tiff.writeUInt32LE(26,18);tiff.writeUInt32LE(0,22)
 tiff.writeUInt16LE(1,26);tiff.writeUInt16LE(0x9011,28);tiff.writeUInt16LE(2,30)
 tiff.writeUInt32LE(7,32);tiff.writeUInt32LE(44,36);tiff.writeUInt32LE(0,40)
 tiff.write('+09:00\0',44,'binary')
 const withOffset=Buffer.concat([tiff,Buffer.from(' xmp:DateTimeOriginal="2026-06-01T16:30:00Z" ')])
 const known=P.readMeta(withOffset.buffer.slice(withOffset.byteOffset,withOffset.byteOffset+withOffset.length),'2026-12-19')
 assert.deepEqual([known.date,known.time,known.offset],['2026-06-02','01:30','+09:00'],
   'XMP Z 按 EXIF 已知拍摄时区 +09 换算')
 // 全过程：原始元数据 -> inspect 草稿 -> 保存 -> 重新加载 -> 展示 -> 编辑 -> 手动纠正
 files={'/tmp/z.jpg':Buffer.from('xmp:DateTimeOriginal="2026-06-01T16:30:00Z" ')}
 const draft=await P.inspect({tempFilePath:'/tmp/z.jpg',name:'z.jpg',size:files['/tmp/z.jpg'].length},'2026-12-19','聊天文件')
 assert.deepEqual([draft.date,draft.time,draft.rawTime,draft.tzOffset,draft.auto],
   ['2026-06-02','00:30','2026-06-01T16:30:00Z','+08:00',true],'inspect 草稿时区')
 store=baseDb();jp=loadPage('../miniprogram/pages/journey/journey.js');jp.data.family=false;jp.busy=false
 jp.updateDrafts([draft],[])
 await jp.save()
 assert.equal(store.records.length,1)
 const saved=store.records[0]
 assert.deepEqual([saved.photoDate,saved.photoTime,saved.photoRawTime,saved.photoTzOffset],
   ['2026-06-02','00:30','2026-06-01T16:30:00Z','+08:00'],'保存保留原始时间与偏移')
 assert.equal(saved.ts,new Date('2026-06-02T00:30:00').getTime(),'ts 与归档日期一致')
 const S=require('../miniprogram/utils/store.js'),R=require('../miniprogram/utils/route.js')
 const reloaded=S.load() // 重新加载
 const groups=R.group(reloaded,false)
 assert.ok(groups['2026-06-02'],'展示归入 6月2日')
 assert.equal(groups['2026-06-02'].pics[0].time,'00:30','展示时间 00:30')
 assert.ok(!groups['2026-06-01'],'不展示在 6月1日')
 jp.edit({currentTarget:{dataset:{id:saved.id}}})
 assert.deepEqual([jp.data.drafts[0].date,jp.data.drafts[0].time],['2026-06-02','00:30'],'编辑草稿日期时间')
 jp.change({currentTarget:{dataset:{i:0,k:'date'}},detail:{value:'2026-06-01'}}) // 手动纠正
 await jp.save()
 assert.equal(store.records[0].photoDate,'2026-06-01','手动纠正日期生效')
 assert.equal(store.records[0].photoRawTime,'2026-06-01T16:30:00Z','手动纠正后原始时间仍保留')

 // ===== P2 基线缺失禁止覆盖 =====
 const editRec={id:'p1',type:'photo',ts:1,photoPath:'/test/photos/p1.jpg',photoDate:'2026-12-01',
   photoTime:'10:00',place:'',gps:'',family:false,story:'对方最新'}
 for(const badBase of [undefined,'',null,123]){
   store=baseDb([copy(editRec)]);toasts=[]
   jp=loadPage('../miniprogram/pages/journey/journey.js');jp.data.family=false;jp.busy=false
   const d={id:'p1',path:editRec.photoPath,date:'2026-12-01',time:'10:00',place:'',gps:'',
     keep:false,shared:false,story:'旧草稿覆盖',auto:true}
   if(badBase!==undefined)d.base=badBase
   jp.updateDrafts([d],[])
   await jp.save()
   assert.equal(store.records[0].story,'对方最新','基线缺失('+String(badBase)+')不覆盖')
   assert.equal(jp.data.drafts[0].conflict,'no-base')
   assert.ok(toasts.some(t=>/重新打开/.test(t)),'提示重新加载')
   await jp.save() // 连重试仍不覆盖
   assert.equal(store.records[0].story,'对方最新','基线缺失重试仍不覆盖')
 }
 // 混合批次：新照片照常保存，无基线编辑留草稿
 store=baseDb([copy(editRec)])
 jp=loadPage('../miniprogram/pages/journey/journey.js');jp.data.family=false;jp.busy=false
 jp.updateDrafts([
   {path:'new1',date:'2026-12-02',time:'09:00',ready:true,hash:'hn',rawTime:'',tzOffset:'',place:'',gps:'',keep:false,shared:false,story:''},
   {id:'p1',path:editRec.photoPath,date:'2026-12-01',time:'10:00',place:'',gps:'',keep:false,shared:false,story:'旧草稿覆盖',auto:true}],[])
 await jp.save()
 assert.equal(store.records.filter(r=>r.type==='photo').length,2,'混合批次好图照常入库')
 assert.equal(store.records.find(r=>r.id==='p1').story,'对方最新','混合批次无基线不覆盖')
 assert.equal(jp.data.drafts.length,1,'无基线草稿保留')
 // 重新加载（edit 锁定基线）后可正常保存
 jp.edit({currentTarget:{dataset:{id:'p1'}}})
 jp.data.drafts[0].story='重新加载后修改'
 await jp.save()
 assert.equal(store.records.find(r=>r.id==='p1').story,'重新加载后修改','重新加载后可保存')
 console.log('r5-review passed')
}
main().catch(e=>{console.error(e);process.exitCode=1})
