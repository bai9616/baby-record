// 07 R-012 存储安全 + R-012-C 与 care 分支统一实现（虚构数据）：
// 清缓存白名单为空提示无缓存、异常不提示成功、clearingCache 失败释放、保留未知键；
// 清全部两次取消。统一口径见 docs/存储安全整改方案-07.md（care 分支同代码）。
const assert=require('node:assert/strict')
let store,extra={},removed=[],modalAnswers=[],cleared=false
let toasts=[],relaunches=0,infoFail=false
const copy=x=>x&&JSON.parse(JSON.stringify(x))
global.wx={
 getStorageSync:k=>copy(k==='baby-record-v1'?store:extra[k]),
 setStorageSync:(k,x)=>{if(k==='baby-record-v1')store=copy(x);else extra[k]=copy(x)},
 removeStorageSync(k){removed.push(k);delete extra[k]},
 clearStorageSync(){cleared=true;store=undefined;extra={}},
 getStorageInfoSync:()=>{if(infoFail)throw new Error('storage info fail')
   return {keys:['baby-record-v1','baby-record-pending-cleanup-v1','unknown-key','other-app-key']}},
 getFileSystemManager:()=>({mkdirSync(){},unlink(o){o.success&&o.success()},access(o){o.success&&o.success()}}),
 env:{USER_DATA_PATH:'/test'},showToast:o=>toasts.push(o.title),showLoading(){},hideLoading(){},
 showModal:o=>o.success&&o.success({confirm:modalAnswers.length?modalAnswers.shift():true}),
 setClipboardData:o=>o.success&&o.success(),getClipboardData:o=>o.success({data:''}),
 navigateTo(){},navigateBack(){},reLaunch(){relaunches++},setNavigationBarTitle(){},previewImage(){},pageScrollTo(){}
}
global.getApp=()=>({})
let page;global.Page=p=>{page=p;p.data=copy(p.data);p.setData=function(o){Object.assign(this.data,o)}}
store={baby:{name:'虚构',birth:'2026-10-12'},stage:'born',records:[{id:'a',type:'photo',photoPath:'/test/photos/a.jpg'}]}
extra={'baby-record-pending-cleanup-v1':['/test/photos/x.jpg'],'unknown-key':1,'other-app-key':2}
require('../miniprogram/pages/settings/settings.js')

// 白名单为空：明确提示无缓存，不提示清除成功、不重启，未知键全保留，守卫释放可再点
page.clearCache()
assert.ok(store&&store.records.length===1,'主数据保留')
assert.deepEqual(extra['baby-record-pending-cleanup-v1'],['/test/photos/x.jpg'],'清理队列保留')
assert.equal(extra['unknown-key'],1,'未知键保留')
assert.equal(extra['other-app-key'],2,'未知键保留2')
assert.ok(!removed.includes('unknown-key'))
assert.deepEqual(removed,[],'白名单为空不删任何键')
assert.ok(toasts.some(t=>/暂无可清除的缓存/.test(t)),'白名单为空提示无缓存')
assert.ok(!toasts.some(t=>t==='缓存已清除'),'无缓存时不提示清除成功')
assert.equal(relaunches,0,'无缓存不重启页面')
assert.equal(page.clearingCache,false,'提示后 clearingCache 释放')
toasts=[]
page.clearCache()
assert.ok(toasts.some(t=>/暂无可清除的缓存/.test(t)),'释放后可再次点击并提示')

// 重复点击守卫：clearingCache 进行中不重复启动/提示
toasts=[];page.clearingCache=true;page.clearCache()
assert.deepEqual(toasts,[],'进行中重复点击不重复提示')
page.clearingCache=false

// 异常：不提示成功、不重启，clearingCache 释放，恢复后可重试
toasts=[];infoFail=true;page.clearCache()
assert.ok(toasts.some(t=>/清除缓存失败/.test(t)),'异常提示失败')
assert.ok(!toasts.some(t=>t==='缓存已清除'),'异常不提示成功')
assert.equal(relaunches,0,'异常不重启页面')
assert.equal(page.clearingCache,false,'失败后 clearingCache 释放')
assert.equal(extra['unknown-key'],1,'异常时未知键仍保留')
infoFail=false;toasts=[];page.clearCache()
assert.ok(toasts.some(t=>/暂无可清除的缓存/.test(t)),'恢复后重试正常')

// 清全部两次取消：第一次取消、第二次取消，均不删
modalAnswers=[false];page.clearAll();assert.equal(cleared,false)
modalAnswers=[true,false];page.clearAll();assert.equal(cleared,false,'第二次取消不删')
assert.ok(store.records.length===1)
console.log('storage-review 07 + R-012-C ok')
