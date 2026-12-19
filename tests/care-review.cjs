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
 setClipboardData:o=>o.success&&o.success(),navigateTo(){},navigateBack(){},reLaunch(){},setNavigationBarTitle(){},previewImage(){}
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
 console.log('care-review 01 ok')
}
main().catch(e=>{console.error(e);process.exit(1)})
