// 第四轮整改专项（虚构数据，两分支同文件）：
// R-010-E 日记照片各路径最新库提交、R-020-D 恢复完整状态指纹、
// 照片编辑基线保留、日记副本清理、第 39 项拍摄当地日期。
const assert=require('node:assert/strict')
let store,extra={},toasts=[],modals=[],modalCb=null,clip='',copyCb=null,unlinked=[],unlinkFail=false,saveFail=false
const copy=x=>x&&JSON.parse(JSON.stringify(x))
global.wx={
 getStorageSync:k=>copy(k==='baby-record-v1'?store:extra[k]),
 setStorageSync:(k,x)=>{if(saveFail&&k==='baby-record-v1')throw new Error('disk');if(k==='baby-record-v1')store=copy(x);else extra[k]=copy(x)},
 removeStorageSync:k=>{delete extra[k]},
 getStorageInfoSync:()=>({keys:['baby-record-v1',...Object.keys(extra)]}),
 getFileSystemManager:()=>({mkdirSync(){},
   copyFile(o){copyCb=o},
   unlink(o){unlinked.push(o.filePath);if(unlinkFail)o.fail&&o.fail({errMsg:'io'});else o.success&&o.success()},
   access(o){o.success&&o.success()}}),
 env:{USER_DATA_PATH:'/test'},
 showToast:o=>toasts.push(o.title),
 showModal:o=>{modals.push(o);modalCb=o},
 showLoading(){},hideLoading(){},pageScrollTo(){},navigateBack(){},hideShareMenu(){},
 setNavigationBarTitle(){},getClipboardData:o=>o.success({data:clip})
}
global.getApp=()=>({})
let page
global.Page=p=>{page=p;p.data=copy(p.data);p.setData=function(o){Object.assign(this.data,o)}}
const tick=()=>new Promise(r=>setImmediate(r))
const feed90=()=>({id:'f90',type:'feed',ts:Date.now(),kind:'奶粉',ml:90})
function loadPage(path){delete require.cache[require.resolve(path)];require(path);return page}
function diaryPage(records){
  store={baby:{name:'虚构',birth:'2026-10-12'},stage:'born',records:records||[]}
  const p=loadPage('../miniprogram/pages/record/record.js')
  Object.assign(p.data,{type:'note',date:'2026-12-19',time:'10:00',text:'日记',note:'',tempPhoto:'/tmp/x.jpg',browseStop:-1})
  return p
}
async function main(){
 // R-010-E 失败回退：并发新增保留（GPT 复现场景）
 let p=diaryPage([]);let pr=p.submitInner();await tick()
 store.records.push(feed90());copyCb.fail({errMsg:'io'});await pr
 assert.ok(store.records.some(r=>r.id==='f90'),'失败回退并发喂奶保留')
 assert.ok(store.records.some(r=>r.type==='note'&&!r.photoPath),'失败回退只存文字')
 // 成功：并发新增/修改/删除均保留
 p=diaryPage([{id:'a',type:'note',ts:1,text:'旧'},{id:'b',type:'note',ts:2,text:'删'}])
 pr=p.submitInner();await tick()
 store.records.push(feed90());store.records[0].text='并发改';store.records=store.records.filter(r=>r.id!=='b')
 copyCb.success();await pr
 assert.ok(store.records.some(r=>r.id==='f90'),'成功并发新增保留')
 assert.equal(store.records.find(r=>r.id==='a').text,'并发改','成功并发修改保留')
 assert.ok(!store.records.some(r=>r.id==='b'),'成功并发删除保留')
 assert.ok(store.records.some(r=>r.type==='note'&&r.photoPath),'日记带照片落库')
 // 取消（copyFile 取消类失败）：同失败回退，最新库提交
 p=diaryPage([]);pr=p.submitInner();await tick()
 store.records.push(feed90());copyCb.fail({errMsg:'cancel'});await pr
 assert.ok(store.records.some(r=>r.id==='f90'),'取消并发保留')
 // 写库失败：输入保留、新建副本清理、并发数据不动；重试成功一次
 p=diaryPage([]);unlinked=[];saveFail=true
 pr=p.submitInner();await tick();copyCb.success();await pr;saveFail=false
 assert.equal(store.records.length,0,'写库失败不落库')
 assert.equal(unlinked.length,1,'写库失败清理新建副本')
 assert.ok(toasts.some(t=>/保存失败/.test(t)))
 pr=p.submitInner();await tick();copyCb.success();await pr
 assert.equal(store.records.filter(r=>r.type==='note').length,1,'重试只写一次')
 // 副本删除失败入队；已被引用文件绝不删
 p=diaryPage([]);unlinkFail=true;saveFail=true
 pr=p.submitInner();await tick();copyCb.success();await pr
 saveFail=false;unlinkFail=false
 const C=require('../miniprogram/utils/cleanup.js')
 assert.ok(C.loadQueue().length>=1,'删除失败入待清理队列')
 const refPath='/test/photos/ref.jpg'
 store.records.push({id:'ref',type:'photo',ts:1,photoPath:refPath});unlinked=[]
 await p.cleanupOrphanPhoto(refPath)
 assert.ok(!unlinked.includes(refPath),'已被引用文件不删')

 // R-020-D 恢复完整指纹：确认期间各类变化均中止
 const BK=require('../miniprogram/utils/backup.js')
 const backupDb={baby:{name:'虚构',birth:'2026-10-12'},stage:'born',records:[{id:'f1',type:'feed',ts:1,kind:'奶粉',ml:90}]}
 clip=JSON.stringify({db:backupDb,photos:{},meta:{version:1}})
 const mutations={
  '并发新增':s=>s.records.push(feed90()),
  '并发删除':s=>{s.records=[]},
  '同ID内容变化90改120':s=>{s.records[0].ml=120},
  '睡眠起点变化':s=>{s.sleepingStart=222},
  '宝宝资料变化':s=>{s.baby.name='改名'},
  '疫苗计划变化':s=>{s.vaccinePlan={mode:'self'}},
  '设置变化':s=>{s.reminders=[{id:'r1',title:'AD',time:'08:00'}]}
 }
 for(const [name,mut] of Object.entries(mutations)){
   store={baby:{name:'虚构',birth:'2026-10-12'},stage:'born',sleepingStart:111,records:[{id:'f1',type:'feed',ts:1,kind:'奶粉',ml:90}]}
   const sp=loadPage('../miniprogram/pages/settings/settings.js')
   sp.importData();await tick();await tick()
   mut(store)
   const snapshot=copy(store)
   modalCb.success({confirm:true});await tick();await tick();await tick()
   assert.deepEqual(store,snapshot,name+' 中止恢复且数据原样')
   assert.ok(modals.some(m=>/数据已变化/.test(m.title||'')),name+' 提示重新确认')
 }
 // 写入期间变化：commit 前指纹拦截（restoreBackup 异步写照片窗口）
 store={baby:{name:'虚构',birth:'2026-10-12'},stage:'born',sleepingStart:111,records:[{id:'f1',type:'feed',ts:1,kind:'奶粉',ml:90}]}
 const sp2=loadPage('../miniprogram/pages/settings/settings.js')
 sp2.importData();await tick();await tick()
 modalCb.success({confirm:true})
 store.records[0].ml=120 // 确认后、commit 前
 await tick();await tick();await tick()
 assert.equal(store.records[0].ml,120,'写入期间变化中止覆盖')
 assert.equal(store.sleepingStart,111)

 // 照片编辑基线：首次冲突/连续重试不覆盖，重新加载后可编辑，对方删除不复活，明确放弃
 const P=require('../miniprogram/utils/photo.js')
 P.savePixels=async path=>'/test/photos/'+path+'.jpg'
 const editRec={id:'p1',type:'photo',ts:1,photoPath:'/test/photos/p1.jpg',photoDate:'2026-12-01',photoTime:'10:00',place:'',gps:'',family:false,story:'原故事'}
 store={baby:{name:'虚构',birth:'2026-10-12'},stage:'born',stop:3,records:[copy(editRec)]}
 let jp=loadPage('../miniprogram/pages/journey/journey.js');jp.data.family=false;jp.busy=false
 jp.edit({currentTarget:{dataset:{id:'p1'}}});jp.data.drafts[0].story='我的修改'
 store.records[0].story='对方修改'
 await jp.save()
 assert.equal(store.records[0].story,'对方修改','首次冲突不覆盖')
 assert.equal(jp.data.drafts[0].conflict,'modified')
 await jp.save();await jp.save()
 assert.equal(store.records[0].story,'对方修改','连续重试仍不覆盖')
 jp.edit({currentTarget:{dataset:{id:'p1'}}}) // 重新加载刷新基线
 jp.data.drafts[0].story='基于最新再改'
 await jp.save()
 assert.equal(store.records[0].story,'基于最新再改','重新加载后可保存')
 jp.edit({currentTarget:{dataset:{id:'p1'}}});jp.data.drafts[0].story='放弃的修改'
 jp.cancel()
 assert.equal(jp.data.drafts.length,0,'明确放弃清草稿')
 assert.equal(store.records[0].story,'基于最新再改')
 jp.edit({currentTarget:{dataset:{id:'p1'}}});jp.data.drafts[0].story='我的修改'
 store.records=[] // 对方删除
 await jp.save()
 assert.equal(store.records.length,0,'对方删除不复活')
 assert.equal(jp.data.drafts[0].conflict,'deleted')
 await jp.save()
 assert.equal(store.records.length,0,'删除后重试仍不复活')

 // 第 39 项拍摄当地日期
 const st=P.stamp
 assert.equal(st('2026-01-01T00:30:00+09:00','2026-12-19').date,'2026-01-01','明确偏移保留当地日期（跨年）')
 assert.equal(st('2025-12-31T23:30:00-05:00','2026-12-19').date,'2025-12-31','海外负偏移保留当地日期')
 assert.equal(st('2026-03-01T00:10:00+08:00','2026-12-19').date,'2026-03-01','跨月边界')
 assert.deepEqual([st('2026-06-01T16:30:00Z','2026-12-19').date,st('2026-06-01T16:30:00Z','2026-12-19').time],
   ['2026-06-02','00:30'],'Z 未知时区默认北京时间（UTC 零点附近）')
 assert.deepEqual([st('2026-06-01T16:00:00Z','2026-12-19').date,st('2026-06-01T16:00:00Z','2026-12-19').time],
   ['2026-06-02','00:00'],'北京时间零点')
 assert.equal(st('2026-06-01T16:30:00Z','2026-12-19','-05:00').date,'2026-06-01','Z 已知拍摄时区优先')
 assert.equal(st('2026:06:01 10:00:00','2026-12-19').date,'2026-06-01','无偏移墙钟')
 assert.equal(st('','2026-12-19'),null,'无时间信息')
 assert.equal(st('2026-02-30T10:00:00+08:00','2026-12-19'),null,'非法日期不滚月')
 const raw=st('2026-01-01T00:30:00+09:00','2026-12-19')
 assert.equal(raw.raw,'2026-01-01T00:30:00+09:00','保留原始时间')
 assert.equal(raw.offset,'+09:00','保留偏移供手动纠正')
 console.log('r4-review passed')
}
main()
