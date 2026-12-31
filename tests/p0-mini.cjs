const assert=require('node:assert/strict');const {randomBytes}=require('node:crypto');
let loaded, db=new Map(), alerts=[];
global.Page=p=>loaded=p;
global.wx={getStorageSync:k=>db.get(k)||'',setStorageSync:(k,v)=>db.set(k,structuredClone(v)),getFileSystemManager:()=>({}),env:{USER_DATA_PATH:'/test'},request(){throw Error('no network');},showToast:o=>alerts.push(o.title),showModal:o=>{alerts.push(o.title);o.success?.({confirm:true});},setNavigationBarTitle(){},navigateBack(){},getRandomValues(o){o.success({randomValues:Uint8Array.from(randomBytes(o.length)).buffer});}};
function page(name){const f=require.resolve('../miniprogram/pages/'+name+'/'+name+'.js');delete require.cache[f];require(f);const d=loaded;return {...d,data:structuredClone(d.data),setData(x){Object.assign(this.data,x);}};}
(async()=>{
 const store=require('../miniprogram/utils/store')
 const fixture=store.load()
 require('../miniprogram/utils/feeding').configure(fixture,'local','born','formula')
 store.save(fixture)
 let p=page('record');p.onLoad({type:'feed'});Object.assign(p.data,{ml:'90',note:'测试',date:'2026-12-15',time:'10:05'});await Promise.all([p.submit(),p.submit()]);
 const S=require('../miniprogram/utils/store.js');let [r]=S.load().records;assert.equal(S.load().records.length,1);
 p=page('record');p.onLoad({type:'feed',id:r.id});p.data.ml='100';await p.submit();assert.equal(S.load().records[0].ml,100);
 p=page('settings');p.data.feedPassword='test password 123';await p.exportFeedBackup();const text=p.data.feedBackup;assert.match(text,/"version":1/);
 db=new Map();p=page('settings');Object.assign(p.data,{feedPassword:'incorrect pass 123',feedBackup:text});await p.importFeedBackup();assert.equal(S.load().records.length,0);
 for(let i=0;i<2;i++){Object.assign(p.data,{feedPassword:'test password 123',feedBackup:text});await p.importFeedBackup();}
 const restored=S.load().records;assert.equal(restored.length,1);assert.equal(restored[0].ml,100);assert.equal(restored[0].ts,r.ts);
 p=page('timeline');p.del({currentTarget:{dataset:{id:r.id}}});assert.equal(S.load().records.length,0);
 console.log('PASS Mini Program mocked: add/double submit/edit/reopen/delete/wrong-password/clean-device restore/dedupe');
})().catch(e=>{console.error(e);process.exitCode=1;});
