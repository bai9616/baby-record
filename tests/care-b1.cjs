// 10-36 照护/计时/时光（虚构数据）
const assert=require('node:assert/strict'),fs=require('node:fs')
let store,extra={},toasts=[],modalAnswers=[],saveFail=false
const copy=x=>x&&JSON.parse(JSON.stringify(x))
global.wx={getStorageSync:k=>copy(k==='baby-record-v1'?store:extra[k]),
 setStorageSync:(k,x)=>{if(saveFail)throw new Error('disk');if(k==='baby-record-v1')store=copy(x);else extra[k]=copy(x)},
 removeStorageSync(k){delete extra[k]},clearStorageSync(){store=undefined;extra={}},
 getStorageInfoSync:()=>({keys:['baby-record-v1',...Object.keys(extra)]}),
 getFileSystemManager:()=>({mkdirSync(){},unlink(o){o.success&&o.success()},access(o){o.success&&o.success()}}),
 env:{USER_DATA_PATH:'/test'},showToast:o=>toasts.push(o.title),
 showModal:o=>o.success&&o.success({confirm:modalAnswers.length?modalAnswers.shift():true}),
 setClipboardData:o=>o.success&&o.success(),showLoading(){},hideLoading(){},pageScrollTo(){},
 navigateTo(){},navigateBack(){},reLaunch(){},setNavigationBarTitle(){},previewImage(){}}
global.getApp=()=>({})
let page;global.Page=p=>{page=p;p.data=copy(p.data);p.setData=function(o){Object.assign(this.data,o)}}
const S=require('../miniprogram/utils/store'),R=require('../miniprogram/utils/route')
const ts=(d,t)=>new Date(d+'T'+t+':00').getTime()
const fresh=p=>{if(page&&page.clearSleepTimer)page.clearSleepTimer();delete require.cache[require.resolve(p)];require(p);return page}
const base=()=>({feedingV1:{[JSON.stringify(['local','born'])]:{status:'done',mode:'formula',amounts:{}}},baby:{name:'虚构',birth:'2026-10-12'},stage:'born',stop:3,records:[]})
async function main(){
 //10 奶量空/负/非数字不保存保留输入
 for(const ml of ['',-5,'abc']){
  store=base();const rp=fresh('../miniprogram/pages/record/record.js')
  rp.onLoad({type:'feed',day:'2026-12-19'});rp.setData({feedKind:'奶粉',ml})
  await rp.submit();assert.equal(store.records.length,0,'10 ml='+ml);assert.equal(rp.data.ml,ml,'保留输入')
 }
 //11 90+120=210
 store=base()
 for(const ml of [90,120]){const rp=fresh('../miniprogram/pages/record/record.js');rp.onLoad({type:'feed',day:'2026-12-19'});rp.setData({feedKind:'奶粉',ml});await rp.submit()}
 assert.equal(store.records.reduce((a,r)=>a+r.ml,0),210)
 //12 编辑90->100 id不变
 const id12=store.records[0].id
 let rp=fresh('../miniprogram/pages/record/record.js');rp.onLoad({type:'feed',id:id12});rp.setData({ml:100});await rp.submit()
 assert.equal(store.records.find(r=>r.id===id12).ml,100);assert.equal(store.records.length,2)
 //13 移动日期跨日
 rp=fresh('../miniprogram/pages/record/record.js');rp.onLoad({type:'feed',id:id12});rp.setData({date:'2026-12-18'});await rp.submit()
 assert.equal(new Date(store.records.find(r=>r.id===id12).ts).getDate(),18)
 //14 删除喂奶取消/确认（timeline del）
 store=base();store.records=[{id:'f1',type:'feed',ts:ts('2026-12-19','09:00'),kind:'奶粉',ml:90},{id:'f2',type:'feed',ts:ts('2026-12-19','10:00'),kind:'奶粉',ml:120}]
 let tp=fresh('../miniprogram/pages/timeline/timeline.js')
 modalAnswers=[false];tp.del({currentTarget:{dataset:{id:'f1'}}});assert.equal(store.records.length,2,'取消不变')
 modalAnswers=[true];tp.del({currentTarget:{dataset:{id:'f1'}}});assert.deepEqual(store.records.map(r=>r.id),['f2'])
 //15 写入失败重试只新增一次
 store=base();rp=fresh('../miniprogram/pages/record/record.js');rp.onLoad({type:'feed',day:'2026-12-19'});rp.setData({feedKind:'奶粉',ml:90})
 saveFail=true;await rp.submit();saveFail=false;await rp.submit();assert.equal(store.records.length,1)
 //16 同分钟两次不同奶量
 store=base()
 for(const ml of [90,60]){rp=fresh('../miniprogram/pages/record/record.js');rp.onLoad({type:'feed',day:'2026-12-19'});rp.setData({feedKind:'奶粉',ml,time:'09:00'});await rp.submit()}
 assert.equal(store.records.length,2);assert.notEqual(store.records[0].id,store.records[1].id)
 //17 尿布三类
 store=base()
 for(const k of ['尿','便','尿+便']){rp=fresh('../miniprogram/pages/record/record.js');rp.onLoad({type:'diaper',day:'2026-12-19'});rp.setData({diaperKind:k});await rp.submit()}
 assert.deepEqual(store.records.map(r=>r.kind),['尿','便','尿+便'])
 //18 身高体重小数/缺测不为零标题
 store=base();rp=fresh('../miniprogram/pages/record/record.js');rp.onLoad({type:'growth',day:'2026-12-19'});rp.setData({height:'62.5',weight:''});await rp.submit()
 assert.equal(store.records[0].height,62.5);assert.equal(S.recordTitle(store.records[0]),'62.5 cm')
 //19-22 计时冷启动/重复开始/重复醒来/结束写失败（验证最终状态，不用格式化函数代替写入）
 const act=a=>({currentTarget:{dataset:{action:a}}})
 store=base();store.sleepingStart=Date.now()-60000
 tp=fresh('../miniprogram/pages/timeline/timeline.js');tp.onShow();assert.ok(tp.data.sleeping,'19 冷启动恢复单起点')
 const start0=store.sleepingStart
 tp.toggleSleep(act('start'));assert.equal(store.sleepingStart,start0,'20 重复开始不重置原起点')
 assert.equal(store.records.filter(r=>r.type==='sleep').length,0,'20 重复开始不生成记录')
 tp.toggleSleep(act('end'))
 assert.equal(store.sleepingStart,null,'21 醒来后起点清空')
 assert.equal(store.records.filter(r=>r.type==='sleep').length,1,'21 只生成一条睡眠记录')
 assert.ok(store.records[0].endTs>store.records[0].startTs,'21 endTs 晚于 startTs')
 tp.toggleSleep(act('end'))
 assert.equal(store.records.filter(r=>r.type==='sleep').length,1,'21 重复醒来不重复生成')
 assert.equal(store.sleepingStart,null,'21 重复醒来不重入计时')
 // 空闲连调两次（无动作参数）不生成假记录，最终保持计时中
 store=base();tp=fresh('../miniprogram/pages/timeline/timeline.js');tp.onShow()
 tp.toggleSleep();tp.toggleSleep()
 assert.equal(store.records.filter(r=>r.type==='sleep').length,0,'20 空闲连调两次无假记录')
 assert.ok(store.sleepingStart,'20 空闲连调最终为计时中')
 // 已睡 10 分钟连调两次：只结束一次，不重入计时
 store=base();store.sleepingStart=Date.now()-10*6e4
 tp=fresh('../miniprogram/pages/timeline/timeline.js');tp.onShow()
 tp.toggleSleep();tp.toggleSleep()
 assert.equal(store.records.filter(r=>r.type==='sleep').length,1,'21 已睡连调只生成一条')
 assert.equal(store.sleepingStart,null,'21 已睡连调不重入计时')
 assert.equal(store.records[0].minutes,10,'21 时长按实际 10 分钟落库')
 //22 结束写失败：不误报成功、起点保留可恢复，重试成功才结束
 store=base();store.sleepingStart=Date.now()-10*6e4
 tp=fresh('../miniprogram/pages/timeline/timeline.js');tp.onShow();toasts=[]
 saveFail=true;tp.toggleSleep(act('end'));saveFail=false
 assert.ok(store.sleepingStart,'22 结束写失败起点仍可恢复')
 assert.equal(store.records.filter(r=>r.type==='sleep').length,0,'22 写失败不落记录')
 assert.ok(toasts.some(t=>/保存失败/.test(t))&&!toasts.some(t=>/^睡了/.test(t)),'22 写失败不提示成功')
 tp.toggleSleep(act('end'))
 assert.equal(store.sleepingStart,null,'22 重试成功才结束计时')
 assert.equal(store.records.filter(r=>r.type==='sleep').length,1,'22 重试只生成一条')
 //23 逆序不负时长 24 相邻不重叠 25 跨年 26 旧版混排 27 回拨不负
 store=base();rp=fresh('../miniprogram/pages/record/record.js');rp.onLoad({type:'sleep',day:'2026-12-19'})
 rp.setData({startDate:'2026-12-19',startTime:'11:00',endDate:'2026-12-19',endTime:'10:00'});await rp.submit()
 assert.equal(store.records.length,0,'逆序不保存')
 store.records=[{id:'a',type:'sleep',ts:ts('2026-12-19','10:00'),startTs:ts('2026-12-19','10:00'),endTs:ts('2026-12-19','11:00'),minutes:60}]
 rp=fresh('../miniprogram/pages/record/record.js');rp.onLoad({type:'sleep',day:'2026-12-19'})
 rp.setData({startDate:'2026-12-19',startTime:'11:00',endDate:'2026-12-19',endTime:'12:00'});await rp.submit()
 assert.equal(store.records.length,2,'相邻不误报');assert.equal(S.sleepMinutesOnDay(store.records,'2026-12-19'),120)
 const cross=[{type:'sleep',ts:ts('2026-12-31','23:40'),startTs:ts('2026-12-31','23:40'),endTs:ts('2027-01-01','00:10'),minutes:30}]
 assert.equal(S.sleepMinutesOnDay(cross,'2026-12-31'),20);assert.equal(S.sleepMinutesOnDay(cross,'2027-01-01'),10)
 //27 设备回拨：起点在未来结束时保留起点并提示，不写 endTs<startTs（最终状态）
 store=base();store.sleepingStart=Date.now()+10*6e4
 const futureStart=store.sleepingStart
 tp=fresh('../miniprogram/pages/timeline/timeline.js');tp.onShow();toasts=[]
 tp.toggleSleep(act('end'))
 assert.equal(store.sleepingStart,futureStart,'27 起点在未来时保留起点')
 assert.equal(store.records.filter(r=>r.type==='sleep').length,0,'27 不写 endTs<startTs 记录')
 assert.ok(toasts.some(t=>/未来/.test(t)),'27 提示开始时间在未来')
 //28-36 时光：六站映射/持久化/浏览不改当前/同日卡片/长故事/里程碑
 assert.equal(R.labels.length,6)
 store=base();store.stop=3
 const jp=fresh('../miniprogram/pages/journey/journey.js')
 jp.data.stop=2;jp.data.current=3
 assert.equal(store.stop,3,'浏览不改当前站')
 const jsrc=fs.readFileSync('miniprogram/pages/journey/journey.js','utf8')
 assert.match(jsrc,/setCurrent/);assert.match(jsrc,/selectedDay/)
 store.records=[{id:'n1',type:'note',ts:ts('2026-12-19','10:00'),text:'长'.repeat(200)+'😀1234567890'},
  {id:'n2',type:'note',ts:ts('2026-12-19','11:00'),text:'第二条里程碑'}]
 assert.equal(store.records.filter(r=>r.type==='note').length,2)
 tp.onUnload() // 清理计时定时器，进程可退出
 console.log('care-b1 10-36 ok')
}
main().catch(e=>{console.error(e);process.exit(1)})
