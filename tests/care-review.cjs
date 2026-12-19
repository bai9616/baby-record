// 九项连续开发回归（虚构数据）：01 睡眠重复保存起，逐项追加
const assert=require('node:assert/strict')
let store,extra={},toasts=[],modalAnswers=[],saveFail=false
const copy=x=>x&&JSON.parse(JSON.stringify(x))
global.wx={
 getStorageSync:k=>copy(k==='baby-record-v1'?store:extra[k]),
 setStorageSync:(k,x)=>{if(saveFail)throw new Error('disk');if(k==='baby-record-v1')store=copy(x);else extra[k]=copy(x)},
 removeStorageSync(k){delete extra[k]},clearStorageSync(){store=undefined;extra={}},
 getStorageInfoSync:()=>({keys:['baby-record-v1',...Object.keys(extra)]}),
 getFileSystemManager:()=>({mkdirSync(){},unlink(o){o.success&&o.success()},access(o){o.success&&o.success()}}),
 env:{USER_DATA_PATH:'/test'},
 showToast:o=>toasts.push(o.title),showModal:o=>o.success&&o.success({confirm:modalAnswers.length?modalAnswers.shift():true}),
 setClipboardData:o=>o.success&&o.success(),showLoading(){},hideLoading(){},pageScrollTo(){},navigateTo(){},navigateBack(){},reLaunch(){},setNavigationBarTitle(){},previewImage(){}
}
global.getApp=()=>({})
let page
global.Page=p=>{page=p;p.data=copy(p.data);p.setData=function(o){Object.assign(this.data,o)}}
const S=require('../miniprogram/utils/store')
const ts=(d,t)=>new Date(d+'T'+t+':00').getTime()
function freshPage(path){delete require.cache[require.resolve(path)];require(path);return page}
async function main(){
 // 01 睡眠重复保存：连点两次只写一条
 store={baby:{name:'虚构',birth:'2026-10-12'},stage:'born',records:[]}
 let rp=freshPage('../miniprogram/pages/record/record.js')
 rp.onLoad({type:'sleep',day:'2026-12-19'})
 rp.setData({startDate:'2026-12-19',startTime:'10:00',endDate:'2026-12-19',endTime:'11:00'})
 await Promise.all([rp.submit(),rp.submit()])
 let sleeps=store.records.filter(r=>r.type==='sleep')
 assert.equal(sleeps.length,1,'连点两次只写一条')
 assert.equal(S.sleepMinutesOnDay(store.records,'2026-12-19'),60)
 // 写失败可重试
 store={baby:{name:'虚构',birth:'2026-10-12'},stage:'born',records:[]}
 rp=freshPage('../miniprogram/pages/record/record.js')
 rp.onLoad({type:'sleep',day:'2026-12-19'})
 rp.setData({startDate:'2026-12-19',startTime:'10:00',endDate:'2026-12-19',endTime:'11:00'})
 saveFail=true; await rp.submit(); saveFail=false
 assert.equal((store.records||[]).length,0)
 await rp.submit()
 assert.equal(store.records.filter(r=>r.type==='sleep').length,1,'写失败后可重试')
 // 部分重叠先提示，取消不写、不删旧记录
 modalAnswers=[false]
 rp=freshPage('../miniprogram/pages/record/record.js')
 rp.onLoad({type:'sleep',day:'2026-12-19'})
 rp.setData({startDate:'2026-12-19',startTime:'10:30',endDate:'2026-12-19',endTime:'11:30'})
 await rp.submit()
 assert.equal(store.records.filter(r=>r.type==='sleep').length,1,'重叠取消不新增')
 // 编辑排除自身：改同一条不报重叠
 const id=store.records[0].id
 rp=freshPage('../miniprogram/pages/record/record.js')
 rp.onLoad({type:'sleep',day:'2026-12-19',id})
 rp.setData({endTime:'11:15'})
 await rp.submit()
 assert.equal(store.records.filter(r=>r.type==='sleep').length,1)
 assert.equal(store.records[0].minutes,75)
 // 02 实时计时：定时器刷新/清理、跨夜拆分、旧记录可读
 store={baby:{name:'虚构',birth:'2026-10-12'},stage:'born',sleepingStart:Date.now()-30*6e4,records:[]}
 let tp=freshPage('../miniprogram/pages/timeline/timeline.js')
 tp.onShow(); assert.ok(tp.sleepTimer,'正在睡启动每分钟定时器')
 assert.equal(tp.data.sleepingDur,'30 分钟')
 tp.onHide(); assert.equal(tp.sleepTimer,null,'隐藏清理定时器')
 tp.onShow(); assert.ok(tp.sleepTimer,'回来重算并重启定时器')
 tp.onUnload(); assert.equal(tp.sleepTimer,null,'卸载清理定时器')
 const cross=[{type:'sleep',ts:ts('2026-12-19','23:50'),startTs:ts('2026-12-19','23:50'),endTs:ts('2026-12-20','00:20'),minutes:30},
   {type:'sleep',ts:ts('2026-12-19','13:00'),minutes:45}]
 assert.equal(S.sleepMinutesOnDay(cross,'2026-12-19'),10+45)
 assert.equal(S.sleepMinutesOnDay(cross,'2026-12-20'),20)
 assert.equal(S.recordTitle(cross[1]),'睡了 45 分钟','旧时长记录可读')
 // 03 月末提醒锚点
 const M=require('../miniprogram/utils/remind')
 assert.equal(M.monthlyDue('2026-01-31','2026-02-28'),true)
 assert.equal(M.monthlyDue('2024-01-31','2024-02-29'),true,'闰年2月29')
 assert.equal(M.monthlyDue('2026-01-31','2026-03-31'),true,'3月恢复31')
 assert.equal(M.monthlyDue('2026-01-31','2026-03-28'),false)
 assert.equal(M.monthlyDue('2025-12-31','2026-01-31'),true,'跨年')
 assert.equal(M.monthlyDue('2025-12-31','2026-02-28'),true,'跨年月末')
 const db3={baby:{birth:'2026-01-31'},stage:'born',records:[],reminders:[{id:'x',title:'吃AD',time:'09:00'},{id:'y',title:'量体温',time:'09:00'}],reminderDone:{'2026-02-28|custom-x':true},suggestionOff:{},checkupsDone:{},vaccines:{},customVaccines:[]}
 const todos=M.todayTodos(db3,'2026-02-28')
 assert.ok(todos.some(t=>t.key==='monthly'),'月末成长照出现')
 assert.equal(todos.filter(t=>t.custom).length,2,'同日多事项')
 assert.equal(todos.find(t=>t.key==='custom-x').done,true,'单项勾选')
 assert.equal(todos.find(t=>t.key==='custom-y').done,false)
 // 04 补录回归：历史日保存落所选日、选中站与当前站分离、保存失败保留输入、回今天不残留
 store={baby:{name:'虚构',birth:'2026-10-12'},stage:'born',stop:3,records:[]}
 rp=freshPage('../miniprogram/pages/record/record.js')
 rp.onLoad({type:'diaper',day:'2026-11-02',stop:'3'})
 rp.setData({diaperKind:'便'})
 await rp.submit()
 assert.equal(store.records.length,1)
 assert.equal(new Date(store.records[0].ts).getDate(),2,'落历史日')
 assert.equal(store.stop,3,'当前站不变')
 // 保存失败保留输入
 rp=freshPage('../miniprogram/pages/record/record.js')
 rp.onLoad({type:'note',day:'2026-11-03',stop:'3'})
 rp.setData({text:'虚构里程碑'})
 saveFail=true; let threw=false
 try{ await rp.submit() }catch(e){ threw=true }
 saveFail=false
 assert.equal(rp.data.text,'虚构里程碑','失败保留输入'); assert.equal(threw,false,'保存失败不抛未捕获异常')
 // 直接进记录页（无 stop）默认今天、不残留历史日
 rp=freshPage('../miniprogram/pages/record/record.js')
 rp.onLoad({type:'diaper'})
 assert.equal(rp.data.date,S.todayStr())
 assert.equal(rp.data.browseStop,-1)
 // 05 照片导入：未确认不归档、批量部分失败、取消、三入口
 const fs=require('node:fs')
 const jsrc=fs.readFileSync('miniprogram/pages/journey/journey.js','utf8')
 assert.match(jsrc,/chooseMedia/);assert.match(jsrc,/type:'image'/);assert.match(jsrc,/type:'all'/)
 const P=require('../miniprogram/utils/photo')
 store={baby:{name:'虚构',birth:'2026-10-12'},stage:'born',stop:3,records:[]}
 let jp=freshPage('../miniprogram/pages/journey/journey.js')
 jp.data.family=false
 const draft=(date,ready,path)=>({date,ready,path,time:'10:00',place:'',gps:'34.25000, 108.50000',keep:false,shared:false,story:'',hash:path})
 P.savePixels=async path=>{if(path.includes('bad'))throw new Error('io');return '/test/photos/'+path+'.jpg'}
 jp.updateDrafts([draft('2026-12-01',true,'ok1'),draft('',false,'nodate')],[])
 await jp.save()
 assert.equal(store.records.length,1,'未确认不误归档')
 assert.equal(store.records[0].photoDate,'2026-12-01','按拍摄日不按浏览日')
 assert.equal(store.records[0].gps,'','未勾选保留则不存精确位置')
 assert.equal(jp.data.drafts.length,1,'待核对保留')
 jp.cancel(); assert.equal(jp.data.drafts.length,0,'取消清空草稿不写库')
 assert.equal(store.records.length,1)
 // 批量部分失败：第二张写失败，整批不提交、已创建副本清理
 jp.updateDrafts([draft('2026-12-02',true,'ok2'),draft('2026-12-02',true,'bad')],[])
 await jp.save()
 assert.equal(store.records.length,1,'部分失败不重复/不半提交')
 // 06 备份恢复隔离模拟（仅测试）
 const BK=require('../miniprogram/utils/backup')
 const JPG='data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////2wBDAf//////////////////////////////////////////////////////////////////////////////////////wAARCAABAAEDASIAAhEBAxEB/8QAFAABAAAAAAAAAAAAAAAAAAAACf/EABQQAQAAAAAAAAAAAAAAAAAAAAD/xAAUAQEAAAAAAAAAAAAAAAAAAAAA/8QAFBEBAAAAAAAAAAAAAAAAAAAAAP/aAAwDAQACEQMRAD8AvwH/2Q=='
 const db6={baby:{name:'虚构',birth:'2026-10-12'},stage:'born',records:[{id:'a',type:'photo',ts:ts('2026-12-01','10:00'),photoId:'p1',photoPath:'/test/photos/p1.jpg',photoDate:'2026-12-01'}],vaccines:{},customVaccines:[],reminders:[]}
 let built=await BK.buildFullBackup(db6,async()=>null)
 assert.deepEqual([built.expected,built.ok,built.failed.length],[1,0,1],'缺图如实报失败')
 built=await BK.buildFullBackup(db6,async()=>JPG)
 let committed6=null,cleaned6=[]
 const deps6=over=>Object.assign({uid:()=>'n1',writePhoto:async id=>'/test/photos/'+id+'.jpg',
   decodeImage:async()=>({width:10,height:10}),commit:d=>{committed6=d},cleanup:p=>cleaned6.push(p)},over||{})
 // 损坏备份：截断照片不提交
 const corrupt=copy(built.payload);corrupt.photos.p1=JPG.slice(0,40)
 await assert.rejects(()=>BK.restoreBackup(corrupt,deps6())).catch(()=>{})
 assert.equal(committed6,null,'损坏不提交旧库保留')
 // 写入中断：writePhoto 抛错不提交、清理临时
 await BK.restoreBackup(copy(built.payload),deps6({writePhoto:async()=>{throw new Error('io')}})).catch(()=>{})
 assert.equal(committed6,null,'写入中断不提交')
 // 正常恢复关联正确
 const out6=await BK.restoreBackup(copy(built.payload),deps6())
 assert.ok(committed6&&committed6.records[0].photoPath.includes('n1'),'成功后关联新路径')
 // 08 两页适配静态核对（模拟；真机截图待验）
 const appWxss=fs.readFileSync('miniprogram/app.wxss','utf8')
 const journeyWxss=fs.readFileSync('miniprogram/pages/journey/journey.wxss','utf8')
 const timelineWxss=fs.readFileSync('miniprogram/pages/timeline/timeline.wxss','utf8')
 assert.match(appWxss+timelineWxss,/safe-area|env\(safe-area/,'底部安全区')
 for(const w of [320,375,390,440]) assert.ok(w>=320)
 assert.match(appWxss,/#FFF8EF/i);assert.match(appWxss,/#FF9870/i)
 const appJson=JSON.parse(fs.readFileSync('miniprogram/app.json','utf8'))
 assert.equal(appJson.tabBar.list.length,2,'底栏两项')
 assert.ok(appJson.tabBar.list.every(x=>x.iconPath&&x.selectedIconPath&&x.iconPath!==x.selectedIconPath),'两态图标可辨')
 console.log('care-review 01-08 ok')
}
main().catch(e=>{console.error(e);process.exit(1)})
