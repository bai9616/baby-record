// 07 R-012 存储安全（虚构数据）：清缓存白名单、清全部两次取消
const assert=require('node:assert/strict')
let store,extra={},removed=[],modalAnswers=[],cleared=false
const copy=x=>x&&JSON.parse(JSON.stringify(x))
global.wx={
 getStorageSync:k=>copy(k==='baby-record-v1'?store:extra[k]),
 setStorageSync:(k,x)=>{if(k==='baby-record-v1')store=copy(x);else extra[k]=copy(x)},
 removeStorageSync(k){removed.push(k);delete extra[k]},
 clearStorageSync(){cleared=true;store=undefined;extra={}},
 getStorageInfoSync:()=>({keys:['baby-record-v1','baby-record-pending-cleanup-v1','unknown-key','other-app-key']}),
 getFileSystemManager:()=>({mkdirSync(){},unlink(o){o.success&&o.success()},access(o){o.success&&o.success()}}),
 env:{USER_DATA_PATH:'/test'},showToast(){},showLoading(){},hideLoading(){},
 showModal:o=>o.success&&o.success({confirm:modalAnswers.length?modalAnswers.shift():true}),
 setClipboardData:o=>o.success&&o.success(),getClipboardData:o=>o.success({data:''}),
 navigateTo(){},navigateBack(){},reLaunch(){},setNavigationBarTitle(){},previewImage(){},pageScrollTo(){}
}
global.getApp=()=>({})
let page;global.Page=p=>{page=p;p.data=copy(p.data);p.setData=function(o){Object.assign(this.data,o)}}
store={baby:{name:'虚构',birth:'2026-10-12'},stage:'born',records:[{id:'a',type:'photo',photoPath:'/test/photos/a.jpg'}]}
extra={'baby-record-pending-cleanup-v1':['/test/photos/x.jpg'],'unknown-key':1,'other-app-key':2}
require('../miniprogram/pages/settings/settings.js')
page.clearCache()
assert.ok(store&&store.records.length===1,'主数据保留')
assert.deepEqual(extra['baby-record-pending-cleanup-v1'],['/test/photos/x.jpg'],'清理队列保留')
assert.equal(extra['unknown-key'],1,'未知键保留')
assert.equal(extra['other-app-key'],2,'未知键保留2')
assert.ok(!removed.includes('unknown-key'))
// 清全部两次取消：第一次取消、第二次取消，均不删
modalAnswers=[false];page.clearAll();assert.equal(cleared,false)
modalAnswers=[true,false];page.clearAll();assert.equal(cleared,false,'第二次取消不删')
assert.ok(store.records.length===1)
console.log('storage-review 07 ok')
