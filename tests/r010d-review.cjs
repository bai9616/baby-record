// 第三轮整改专项（虚构数据）：R-010-D 照片保存并发增量提交、D-42b 逐张保存、
// D-41/42 HEIC 完整性、R-012-C 清缓存统一口径。两分支同文件。
const assert=require('node:assert/strict')
let store,extra={},toasts=[],saveFail=false,unlinked=[],relaunches=0,reLaunchFail=false
const copy=x=>x&&JSON.parse(JSON.stringify(x))
const files={}
global.wx={
 getStorageSync:k=>copy(k==='baby-record-v1'?store:extra[k]),
 setStorageSync:(k,x)=>{if(saveFail)throw new Error('disk');if(k==='baby-record-v1')store=copy(x);else extra[k]=copy(x)},
 removeStorageSync(k){delete extra[k]},
 getStorageInfoSync:()=>({keys:['baby-record-v1',...Object.keys(extra)]}),
 getFileSystemManager:()=>({mkdirSync(){},
   unlink(o){unlinked.push(o.filePath);o.success&&o.success()},
   access(o){o.success&&o.success()},
   stat(o){const f=files[o.path];if(f)o.success({stats:{size:f.length}});else o.fail&&o.fail({errMsg:'no file'})},
   readFile(o){const f=files[o.filePath];if(!f)return o.fail&&o.fail({errMsg:'no file'})
     const start=o.position||0,len=o.length||f.length
     o.success({data:f.buffer.slice(f.byteOffset+start,f.byteOffset+Math.min(f.length,start+len))})}}),
 env:{USER_DATA_PATH:'/test'},
 showToast:o=>toasts.push(o.title),showModal:o=>o.success&&o.success({confirm:true}),
 showLoading(){},hideLoading(){},pageScrollTo(){},navigateTo(){},navigateBack(){},
 reLaunch(o){relaunches++;if(reLaunchFail&&o.fail)o.fail()},
 setNavigationBarTitle(){},previewImage(){},hideTabBar(){},showTabBar(){},hideShareMenu(){},
 setClipboardData:o=>o.success&&o.success(),getClipboardData:o=>o.success({data:''})
}
global.getApp=()=>({})
let page
global.Page=p=>{page=p;p.data=copy(p.data);p.setData=function(o){Object.assign(this.data,o)}}
const P=require('../miniprogram/utils/photo')
const tick=()=>new Promise(r=>setImmediate(r))
function freshJourney(records){
  store={baby:{name:'虚构',birth:'2026-10-12'},stage:'born',stop:3,records:records||[]}
  delete require.cache[require.resolve('../miniprogram/pages/journey/journey.js')]
  require('../miniprogram/pages/journey/journey.js')
  page.data.family=false;page.data.drafts=[];page.data.reports=[];page.busy=false
  return page
}
const draft=(path,extra)=>Object.assign({date:'2026-12-01',ready:true,path,time:'10:00',
  place:'',gps:'',keep:false,shared:false,story:'',hash:'h-'+path},extra||{})
const feed90=()=>({id:'f90',type:'feed',ts:Date.now(),kind:'奶粉',ml:90})
async function main(){
  // 单张：保存期间并发新增 90mL 喂奶不丢失（R-010-D 复现场景）
  let jp=freshJourney([])
  let release;const gate=new Promise(r=>release=r)
  P.savePixels=async path=>{await gate;return '/test/photos/'+path+'.jpg'}
  jp.updateDrafts([draft('a')],[])
  const saving=jp.save();await tick()
  store.records.push(feed90()) // 并发写入
  release();await saving
  assert.ok(store.records.some(r=>r.id==='f90'&&r.ml===90),'并发新增喂奶不丢失')
  assert.equal(store.records.filter(r=>r.type==='photo').length,1,'照片落库')
  assert.equal(jp.data.drafts.length,0)
  // 多张 + 部分失败：好图保存、坏图留草稿，重试只补坏图不重复（D-42b）
  jp=freshJourney([])
  P.savePixels=async path=>{if(path.includes('bad'))throw new Error('io');return '/test/photos/'+path+'.jpg'}
  jp.updateDrafts([draft('ok1'),draft('bad'),draft('ok2')],[])
  await jp.save()
  assert.equal(store.records.filter(r=>r.type==='photo').length,2,'好图正常保存')
  assert.deepEqual(jp.data.drafts.map(d=>d.path),['bad'],'坏图保留草稿重试')
  P.savePixels=async path=>'/test/photos/'+path+'.jpg'
  await jp.save()
  assert.equal(store.records.filter(r=>r.type==='photo').length,3,'重试补齐且不重复')
  assert.equal(new Set(store.records.map(r=>r.id)).size,3)
  // 并发修改编辑对象：不覆盖对方修改，该张留草稿；并发新增保留
  const editRec={id:'p1',type:'photo',ts:1,photoPath:'/test/photos/p1.jpg',photoDate:'2026-12-01',
    photoTime:'10:00',place:'',gps:'',family:false,story:'原故事'}
  jp=freshJourney([copy(editRec)])
  let release2;const gate2=new Promise(r=>release2=r)
  P.savePixels=async path=>{await gate2;return '/test/photos/'+path+'.jpg'}
  jp.updateDrafts([draft('new1'),draft('',{id:'p1',path:'/test/photos/p1.jpg',story:'我的修改'})],[])
  const saving2=jp.save();await tick()
  store.records.find(r=>r.id==='p1').story='并发修改'
  store.records.push(feed90())
  release2();await saving2
  assert.equal(store.records.find(r=>r.id==='p1').story,'并发修改','并发修改不被覆盖')
  assert.ok(store.records.some(r=>r.id==='f90'),'并发新增保留')
  assert.ok(store.records.some(r=>r.type==='photo'&&r.id!=='p1'),'同批新图照常保存')
  assert.deepEqual(jp.data.drafts.map(d=>d.id),['p1'],'冲突编辑留草稿')
  // 并发删除编辑对象：不复活；并发删除其他记录保留删除结果
  jp=freshJourney([copy(editRec),{id:'other',type:'note',ts:2,text:'x'}])
  P.savePixels=async path=>'/test/photos/'+path+'.jpg'
  jp.updateDrafts([draft('',{id:'p1',path:'/test/photos/p1.jpg',story:'改'})],[])
  // 编辑无 await 段，用新图制造异步窗口：同批加一张新图
  let release3;const gate3=new Promise(r=>release3=r)
  P.savePixels=async path=>{await gate3;return '/test/photos/'+path+'.jpg'}
  jp.updateDrafts([draft('new2'),draft('',{id:'p1',path:'/test/photos/p1.jpg',story:'改'})],[])
  const saving3=jp.save();await tick()
  store.records=store.records.filter(r=>r.id!=='p1'&&r.id!=='other') // 并发删除
  store.records.push(feed90())
  release3();await saving3
  assert.ok(!store.records.some(r=>r.id==='p1'),'并发删除编辑对象不复活')
  assert.ok(!store.records.some(r=>r.id==='other'),'并发删除其他记录不回滚')
  assert.ok(store.records.some(r=>r.id==='f90'))
  // 取消/切预览/卸载：保存中失效不提交，副本清理
  for(const act of ['cancel','preview','unload']){
    jp=freshJourney([]);unlinked=[]
    let rel;const g=new Promise(r=>rel=r)
    P.savePixels=async path=>{await g;return '/test/photos/'+path+'.jpg'}
    jp.updateDrafts([draft('c1')],[])
    const sv=jp.save();await tick()
    if(act==='cancel')jp.cancel()
    else if(act==='preview')jp.switchRole()
    else jp.onUnload()
    rel();await sv
    assert.equal(store.records.length,0,act+' 后不提交')
    assert.ok(unlinked.some(p=>p.includes('c1')),act+' 清理本次副本')
  }
  // 写库失败：草稿全保留、副本清理、不提示成功；恢复后重试只写一次
  jp=freshJourney([]);unlinked=[];toasts=[]
  P.savePixels=async path=>'/test/photos/'+path+'.jpg'
  jp.updateDrafts([draft('w1'),draft('w2')],[])
  saveFail=true;await jp.save();saveFail=false
  assert.equal(store.records.length,0,'写库失败不落库')
  assert.equal(jp.data.drafts.length,2,'写库失败草稿保留')
  assert.equal(unlinked.length,2,'写库失败清理副本')
  assert.ok(toasts.some(t=>/保存失败/.test(t)),'写库失败如实提示')
  await jp.save()
  assert.equal(store.records.filter(r=>r.type==='photo').length,2,'重试成功只写一次')
  // HEIC/HEIF 完整性：24 字节纯 ftyp 头判损坏；结构完整放行；mdat 截断判损坏
  const box=(type,payload)=>{const b=Buffer.alloc(8+payload.length)
    b.writeUInt32BE(8+payload.length,0);b.write(type,4,'ascii');payload.copy(b,8);return b}
  const ftyp=box('ftyp',Buffer.from('heic\x00\x00\x00\x00heicmif1','binary'))
  const meta=box('meta',Buffer.alloc(16))
  const mdat=box('mdat',Buffer.alloc(64,7))
  files['head24']=ftyp.slice(0,24)
  files['good.heic']=Buffer.concat([ftyp,meta,mdat])
  const truncMdat=Buffer.concat([ftyp,meta,mdat]);truncMdat.writeUInt32BE(mdat.length+100,ftyp.length+meta.length)
  files['trunc.heic']=truncMdat
  files['nomdat.heic']=Buffer.concat([ftyp,meta])
  assert.equal(await P.checkFile({path:'head24',size:24}),'corrupt','24字节纯文件头不得通过')
  assert.equal(await P.checkFile({path:'good.heic',size:files['good.heic'].length}),'','结构完整 HEIC 放行')
  assert.equal(await P.checkFile({path:'trunc.heic',size:files['trunc.heic'].length}),'corrupt','mdat 截断判损坏')
  assert.equal(await P.checkFile({path:'nomdat.heic',size:files['nomdat.heic'].length}),'corrupt','无 mdat 判损坏')
  // R-012-C 统一：白名单为空提示、重启失败释放 clearingCache
  store={baby:{name:'虚构',birth:'2026-10-12'},stage:'born',records:[{id:'a',type:'note',ts:1}]}
  extra={'unknown-key':1};toasts=[];relaunches=0
  delete require.cache[require.resolve('../miniprogram/pages/settings/settings.js')]
  require('../miniprogram/pages/settings/settings.js')
  const sp=page
  sp.clearCache()
  assert.ok(toasts.some(t=>/暂无可清除的缓存/.test(t)),'无缓存统一提示文案')
  assert.equal(sp.clearingCache,false,'无缓存释放守卫')
  assert.equal(extra['unknown-key'],1,'未知键保留')
  assert.equal(relaunches,0,'无缓存不重启')
  // 有可清项时重启失败释放守卫且如实提示
  toasts=[];reLaunchFail=true
  sp.clearCache(['unknown-key'])
  assert.ok(toasts.some(t=>/重启失败/.test(t)),'重启失败如实提示')
  assert.equal(sp.clearingCache,false,'重启失败释放 clearingCache')
  reLaunchFail=false
  console.log('r010d-review ok')
}
main().catch(e=>{console.error(e);process.exit(1)})
