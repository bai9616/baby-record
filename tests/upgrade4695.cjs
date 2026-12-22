const assert=require('node:assert/strict')
const path=require('node:path')
const root=process.env.TINYJAR_OLD
if(!root) throw Error('Set TINYJAR_OLD to 4695b57 miniprogram')
const mem=new Map()
global.wx={getStorageSync:k=>structuredClone(mem.get(k)),setStorageSync:(k,v)=>mem.set(k,structuredClone(v)),getFileSystemManager:()=>({}),env:{USER_DATA_PATH:'/fiction'}}
const old=require(path.join(root,'utils/store.js'))
const reload=()=>{const p=require.resolve('../miniprogram/utils/store.js');delete require.cache[p];return require(p)}
const db=old.load()
db.baby={...db.baby,name:'虚构样本',birth:'2026-10-12',extra:42}
db.records=[{id:'sample',type:'feed',ts:1700000000000,ml:80,future:true}]
db.photos=[{id:'x',path:'/fiction/x.jpg',family:false}]
db.sleepStart=1700000000010
db.extension={unknown:'keep'}
old.save(db)
const before=structuredClone(mem.get('baby-record-v1'))
const next=reload()
assert.equal(old.KEY,next.KEY)
const upgraded=next.load()
assert.deepEqual(mem.get(next.KEY),before)
for(const k of Object.keys(before))assert.deepEqual(upgraded[k],before[k],k)
upgraded.records.push({id:'second',type:'feed',ts:1700000000100,ml:90})
next.save(upgraded)
assert.deepEqual(reload().load(),upgraded)
assert.deepEqual(reload().load().photos,before.photos)
console.log('4695b57 fixture upgrade OK')