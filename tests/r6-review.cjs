// 第六轮专项（虚构数据，两分支同文件）：
// P1 R-039-F 照片时区顺序依赖（XMP/EXIF 正反顺序、跨读取块、边界时区、
// 全过程）+ 保存锁边界审计（连点10次/切后台/弹窗取消与失败/写库失败/
// navigateBack 失败/退出迟到回调/编辑中原记录被删）。
// 旧版复现（today=2026-06-01）：A XMP在前错误归档 6月1日23:30 offset+08:00；
// B XMP在前候选丢失。修复后顺序无关。
const assert=require('node:assert/strict')
const copy=x=>x&&JSON.parse(JSON.stringify(x))
let store,extra={},toasts=[],modals=[],modalCb=null,copyCbs=[],navBack=0,navFail=false,saveFail=false,files={}
global.wx={
 getStorageSync:k=>copy(k==='baby-record-v1'?store:extra[k]),
 setStorageSync:(k,x)=>{if(saveFail&&k==='baby-record-v1')throw new Error('disk');if(k==='baby-record-v1')store=copy(x);else extra[k]=copy(x)},
 removeStorageSync:k=>{delete extra[k]},
 getStorageInfoSync:()=>({keys:['baby-record-v1',...Object.keys(extra)]}),
 getFileSystemManager:()=>({mkdirSync(){},
   copyFile(o){copyCbs.push(o)},
   unlink(o){o.success&&o.success()},
   access(o){o.success&&o.success()},
   getFileInfo(o){const f=files[o.filePath];f?o.success({size:f.length,digest:'h-'+o.filePath}):o.fail({errMsg:'no'})},
   stat(o){const f=files[o.path];f?o.success({stats:{size:f.length}}):o.fail({errMsg:'no'})},
   readFile(o){const f=files[o.filePath];if(!f)return o.fail({errMsg:'no'})
     const s=f.subarray(o.position||0,(o.position||0)+(o.length||f.length))
     o.success({data:s.buffer.slice(s.byteOffset,s.byteOffset+s.length)})}}),
 env:{USER_DATA_PATH:'/test'},
 showToast:o=>toasts.push(o.title),
 showModal:o=>{modals.push(o);modalCb=o},
 showLoading(){},hideLoading(){},pageScrollTo(){},
 navigateBack(o){navBack++;if(navFail&&o&&o.fail)o.fail({errMsg:'back fail'})},
 hideShareMenu(){},hideTabBar(){},showTabBar(){},setNavigationBarTitle(){},
 getClipboardData:o=>o.success({data:''}),setClipboardData:o=>o.success&&o.success(),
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
const P=require('../miniprogram/utils/photo.js')
const ab=b=>b.buffer.slice(b.byteOffset,b.byteOffset+b.length)
function tiffOffset(off){const t=Buffer.alloc(64);t.write('II*\0','binary');t.writeUInt32LE(8,4)
 t.writeUInt16LE(1,8);t.writeUInt16LE(0x8769,10);t.writeUInt16LE(4,12);t.writeUInt32LE(1,14);t.writeUInt32LE(26,18)
 t.writeUInt16LE(1,26);t.writeUInt16LE(0x9011,28);t.writeUInt16LE(2,30);t.writeUInt32LE(7,32);t.writeUInt32LE(44,36)
 t.write(off+'\0',44,'binary');return t}
const xmpBuf=raw=>Buffer.from(' xmp:DateTimeOriginal="'+raw+'" ')
const both=(raw,off,order)=>order==='xmp-first'
 ?Buffer.concat([xmpBuf(raw),tiffOffset(off)]):Buffer.concat([tiffOffset(off),xmpBuf(raw)])
async function inspectBuf(buf,today){
 files={'/tmp/p.jpg':buf}
 return P.inspect({tempFilePath:'/tmp/p.jpg',name:'p.jpg',size:buf.length},today,'文件导入')
}
async function main(){
 // ===== R-039-F 用例 A/B 正反顺序（readMeta + inspect 一致）=====
 for(const order of ['xmp-first','exif-first']){
   // A: 15:30Z +09 = 当地 6月2日00:30 > today，不自动归档，原始保留待手选
   const a=P.readMeta(ab(both('2026-06-01T15:30:00Z','+09:00',order)),'2026-06-01')
   assert.equal(a.date,undefined,'A '+order+' 未来不归档')
   const da=await inspectBuf(both('2026-06-01T15:30:00Z','+09:00',order),'2026-06-01')
   assert.deepEqual([da.date,da.auto,da.ready,da.rawTime,da.tzOffset],
     ['',false,false,'2026-06-01T15:30:00Z','+09:00'],'A inspect '+order+' 手动确认且原始保留')
   // B: 16:30Z -05 = 当地 6月1日11:30，允许自动归档
   const b=P.readMeta(ab(both('2026-06-01T16:30:00Z','-05:00',order)),'2026-06-01')
   assert.deepEqual([b.date,b.time,b.offset,b.raw],
     ['2026-06-01','11:30','-05:00','2026-06-01T16:30:00Z'],'B '+order)
   const db=await inspectBuf(both('2026-06-01T16:30:00Z','-05:00',order),'2026-06-01')
   assert.deepEqual([db.date,db.time,db.auto,db.tzOffset],['2026-06-01','11:30',true,'-05:00'],'B inspect '+order)
 }
 // 重算合法->未来（A）与未来->合法（B）已覆盖；重复扫描一致
 const bufB=both('2026-06-01T16:30:00Z','-05:00','xmp-first')
 assert.deepEqual(P.readMeta(ab(bufB),'2026-06-01'),P.readMeta(ab(bufB),'2026-06-01'),'重复扫描一致')
 // XMP 与 EXIF 分属不同读取块：XMP 在首块、TIFF offset 在 4MB 之后
 const big=Buffer.alloc(4*1024*1024+4096,0x20)
 xmpBuf('2026-06-01T16:30:00Z').copy(big,0)
 tiffOffset('-05:00').copy(big,4*1024*1024+1024)
 const dBig=await inspectBuf(big,'2026-06-01')
 assert.deepEqual([dBig.date,dBig.time,dBig.auto,dBig.tzOffset],
   ['2026-06-01','11:30',true,'-05:00'],'跨读取块顺序无关')
 // ===== 边界：跨月/跨年/闰年/非法/UTC零点/半小时/+14/非法偏移/毫秒 =====
 const meta=(raw,today,off)=>off
   ?P.readMeta(ab(both(raw,off,'xmp-first')),today)
   :P.readMeta(ab(xmpBuf(raw)),today)
 const cases=[
  ['2026-01-31T16:30:00Z','2026-12-19',null,'2026-02-01','00:30','+08:00'], // 跨月
  ['2025-12-31T16:30:00Z','2026-12-19',null,'2026-01-01','00:30','+08:00'], // 跨年
  ['2024-02-29T16:30:00Z','2026-12-19',null,'2024-03-01','00:30','+08:00'], // 闰年2/29
  ['2026-06-01T23:59:59Z','2026-12-19',null,'2026-06-02','07:59','+08:00'], // UTC零点前
  ['2026-06-02T00:00:00Z','2026-12-19',null,'2026-06-02','08:00','+08:00'], // UTC零点
  ['2026-06-01T10:00:00+05:30','2026-12-19',null,'2026-06-01','10:00','+05:30'], // 正半小时明确偏移
  ['2026-06-01T10:00:00-03:30','2026-12-19',null,'2026-06-01','10:00','-03:30'], // 负半小时
  ['2026-06-01T01:00:00Z','2026-12-19','+05:30','2026-06-01','06:30','+05:30'], // Z+正半小时已知
  ['2026-06-01T01:00:00Z','2026-12-19','-03:30','2026-05-31','21:30','-03:30'], // Z+负半小时跨日
  ['2026-01-01T00:30:00+14:00','2026-12-19',null,'2026-01-01','00:30','+14:00'], // +14
  ['2025-12-31T11:00:00Z','2026-12-19','+14:00','2026-01-01','01:00','+14:00'], // Z+14跨年
  ['2026-06-01T16:30:00.500Z','2026-12-19',null,'2026-06-02','00:30','+08:00'], // 毫秒
 ]
 for(const [raw,today,off,date,time,offset] of cases){
   const m=meta(raw,today,off)
   assert.deepEqual([m.date,m.time,m.offset,m.raw],[date,time,offset,raw],'边界 '+raw+' '+(off||''))
 }
 assert.equal(meta('2026-02-29T10:00:00Z','2026-12-19').date,undefined,'非闰年2/29非法不滚月')
 assert.equal(meta('2026-06-01T10:00:00+15:00','2026-12-19').date,undefined,'明确偏移+15非法')
 assert.equal(meta('2026-06-01T10:00:00+08:60','2026-12-19').date,undefined,'偏移分钟60非法')
 // EXIF 非法偏移视为未知，Z 默认北京时间，原始保留
 const badOff=meta('2026-06-01T16:30:00Z','2026-12-19','+15:00')
 assert.deepEqual([badOff.date,badOff.time,badOff.offset],['2026-06-02','00:30','+08:00'],'EXIF非法偏移默认北京')
 // 无有效拍摄日期：手动确认
 const dNone=await inspectBuf(Buffer.from('no dates here'),'2026-12-19')
 assert.deepEqual([dNone.date,dNone.auto,dNone.ready],['',false,false],'无日期手动确认')
 assert.ok(/手选日期/.test(dNone.report),'无日期提示手选')
 // ===== 全过程：识别->草稿->保存->重载->展示->再编辑->手动纠正（B 样本）=====
 store=baseDb();navBack=0;copyCbs=[]
 const draft=await inspectBuf(both('2026-06-01T16:30:00Z','-05:00','xmp-first'),'2026-06-01')
 P.savePixels=async path=>'/test/photos/saved.jpg' // canvas 成像真机验，模拟落盘路径
 let jp=loadPage('../miniprogram/pages/journey/journey.js');jp.data.family=false;jp.busy=false
 jp.updateDrafts([draft],[])
 await jp.save()
 assert.equal(store.records.length,1,'全过程保存一条')
 const saved=store.records[0]
 assert.deepEqual([saved.photoDate,saved.photoTime,saved.photoRawTime,saved.photoTzOffset],
   ['2026-06-01','11:30','2026-06-01T16:30:00Z','-05:00'],'保存保留原始与偏移')
 const S=require('../miniprogram/utils/store.js'),R=require('../miniprogram/utils/route.js')
 const groups=R.group(S.load(),false)
 assert.ok(groups['2026-06-01'],'展示归入当地6月1日')
 jp.edit({currentTarget:{dataset:{id:saved.id}}})
 assert.deepEqual([jp.data.drafts[0].date,jp.data.drafts[0].time],['2026-06-01','11:30'],'再编辑草稿')
 jp.change({currentTarget:{dataset:{i:0,k:'date'}},detail:{value:'2026-05-31'}})
 await jp.save()
 assert.equal(store.records[0].photoDate,'2026-05-31','手动纠正生效')
 assert.equal(store.records[0].photoRawTime,'2026-06-01T16:30:00Z','纠正后原始保留')
 assert.equal(store.records[0].photoTzOffset,'-05:00','纠正后偏移保留')

 // ===== 保存锁边界审计 =====
 function recordPage(type,data){
   store=baseDb();navBack=0;copyCbs=[];toasts=[];modals=[];navFail=false;saveFail=false
   const p=loadPage('../miniprogram/pages/record/record.js')
   p.onLoad({type,day:'2026-12-19'})
   Object.assign(p.data,{date:'2026-12-19',time:'10:00',browseStop:-1},data||{})
   return p
 }
 // 1 连点10次 + 2 异步中切后台返回（onHide/onShow 不重置锁）
 let p=recordPage('note',{text:'日记',note:'',tempPhoto:'/tmp/x.jpg'})
 const ps=[];for(let i=0;i<10;i++)ps.push(p.submit())
 if(p.onHide)p.onHide();if(p.onShow)p.onShow()
 ps.push(p.submit());await tick()
 assert.equal(copyCbs.length,1,'连点10次+切后台只保存一次图片')
 copyCbs[0].success();await Promise.all(ps)
 assert.equal(store.records.length,1,'连点10次只写一条');assert.equal(navBack,1,'只返回一次')
 // 3 弹窗取消后立即重试（睡眠重叠确认）
 const sleepRec={id:'s0',type:'sleep',ts:new Date('2026-12-19T10:00:00').getTime(),
   startTs:new Date('2026-12-19T10:00:00').getTime(),endTs:new Date('2026-12-19T11:00:00').getTime(),minutes:60,note:''}
 p=recordPage('sleep',{startDate:'2026-12-19',startTime:'10:30',endDate:'2026-12-19',endTime:'11:30',note:''})
 store=baseDb([copy(sleepRec)])
 let pr=p.submit();await tick();assert.equal(modals.length,1,'重叠弹窗一次')
 modalCb.success({confirm:false});await pr
 assert.equal(store.records.length,1,'取消不写')
 pr=p.submit();await tick();assert.equal(modals.length,2,'取消后可立即重试弹窗')
 // 4 弹窗调用失败释放锁
 modalCb.fail({errMsg:'modal fail'});await pr
 assert.equal(store.records.length,1,'弹窗失败不写')
 pr=p.submit();await tick();assert.equal(modals.length,3,'弹窗失败后可重试')
 modalCb.success({confirm:true});await pr
 assert.equal(store.records.filter(r=>r.type==='sleep').length,2,'确认后保存一条')
 // 6 写库失败后重新保存（纯文字日记）
 p=recordPage('note',{text:'日记',note:'',tempPhoto:''})
 saveFail=true;await p.submit()
 assert.equal(store.records.length,0,'写库失败不落库')
 saveFail=false;await p.submit()
 assert.equal(store.records.length,1,'写库失败释放后重试成功一条')
 // 7 保存成功但 navigateBack 失败：提示手动返回、保持锁定不重复
 p=recordPage('note',{text:'日记',note:'',tempPhoto:''});navFail=true
 await p.submit()
 assert.equal(store.records.length,1);assert.ok(toasts.some(t=>/手动返回/.test(t)),'返回失败提示')
 await p.submit();assert.equal(store.records.length,1,'返回失败后连点不重复保存')
 // 8 页面退出后迟到异步回调：只落库一次、不误弹上一页
 p=recordPage('note',{text:'日记',note:'',tempPhoto:'/tmp/x.jpg'})
 pr=p.submit();await tick();p.onUnload()
 copyCbs[0].success();await pr
 assert.equal(store.records.length,1,'退出后迟到回调落库一次')
 assert.equal(navBack,0,'退出后不 navigateBack 误弹上一页')
 // 10 编辑中原记录被其他入口删除（喂奶编辑）
 p=recordPage('feed',{editId:'f1',ml:90,minutes:0,food:'',note:'',feedKind:'奶粉'})
 store=baseDb([]) // 已被删
 await p.submit()
 assert.equal(store.records.length,0,'编辑对象已删不复活')
 assert.ok(toasts.some(t=>/已被删除/.test(t)),'提示已被删除')
 p.data.editId=''
 await p.submit()
 assert.equal(store.records.length,0,'未设置时不能新建奶粉')
 require('../miniprogram/utils/feeding').configure(store,'local','born','formula')
 await p.submit()
 assert.equal(store.records.length,1,'失败释放后可重新保存')
 // 5 文件复制超时迟到回调、9 照片批量部分成功：已有证据
 // tests/r5-review.cjs（15s超时纯文字一次+迟到副本清理）、
 // tests/r010d-review.cjs（多张部分失败好图保存坏图留草稿重试不重复），本轮复跑引用。
 console.log('r6-review passed')
}
main().catch(e=>{console.error(e);process.exit(1)})
