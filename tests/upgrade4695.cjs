const assert=require('node:assert/strict')
const path=require('node:path')
const root=process.env.TINYJAR_OLD
if(!root) throw Error('Set TINYJAR_OLD to 4695b57 miniprogram')
const mem=new Map()
const photo='/fiction/x.jpg', bytes=require('node:fs').readFileSync(__dirname+'/metadata.jpg')
const files=new Map([[photo,Buffer.from(bytes)]])
const fsm={readFile({filePath,encoding,success}){success({data:files.get(filePath).toString(encoding)})}}
assert.equal(require(path.join(root,'project.config.json')).appid,require('../miniprogram/project.config.json').appid)
global.wx={getStorageSync:k=>structuredClone(mem.get(k)),setStorageSync:(k,v)=>mem.set(k,structuredClone(v)),getFileSystemManager:()=>fsm,env:{USER_DATA_PATH:'/fiction'}}
const old=require(path.join(root,'utils/store.js'))
const target=process.env.TJ_DUAL_ROOT?path.join(process.env.TJ_DUAL_ROOT,'miniprogram'):path.join(__dirname,'../miniprogram')
assert.equal(require(path.join(root,'project.config.json')).appid,require(path.join(target,'project.config.json')).appid)
const reload=()=>{const p=require.resolve(path.join(target,'utils/store.js'));delete require.cache[p];return require(p)}
const db=old.load()
db.baby={...db.baby,name:'虚构样本',birth:'2026-10-12',extra:42}
db.records=[{id:'sample',type:'feed',ts:1700000000000,ml:80,future:true}]
db.photos=[{id:'x',path:'/fiction/x.jpg',family:false}]
db.sleepingStart=1700000000010
db.records.push({id:'n',type:'note',ts:1700000000000,family:true,text:'fixture'},
 {id:'p',type:'photo',ts:1700000000000,photoPath:photo,parentId:'n',family:false})
Object.assign(db,{vaccines:{v:'2023-11-14'},checkupsDone:{c:true},reminders:[{id:'a',time:'08:00'}],feedPresets:[80],suggestionOff:{k:true}})
db.extension={unknown:'keep'}
old.save(db)
const before=structuredClone(mem.get('baby-record-v1'))
const next=reload()
assert.equal(old.KEY,next.KEY)
const upgraded=next.load()
assert.deepEqual(mem.get(next.KEY),before)
for(const k of Object.keys(before))assert.deepEqual(upgraded[k],before[k],k)
assert.equal(next.KEY,'baby-record-v1')
assert.deepEqual(reload().load(),upgraded)
upgraded.records[0].ml=85
upgraded.records.push({id:'second',type:'feed',ts:1700000000100,ml:90})
next.save(upgraded)
assert.deepEqual(reload().load(),upgraded)
assert.deepEqual(reload().load().photos,before.photos)
const again=reload()
assert.equal(again.load().records.reduce((n,r)=>n+(r.ml||0),0),175)
assert.deepEqual(again.load(),upgraded)
const save=wx.setStorageSync
wx.setStorageSync=()=>{throw Error('quota')}
assert.throws(()=>again.commitLatest(d=>{d.records=[]}),/quota/)
wx.setStorageSync=save
assert.deepEqual(again.load(),upgraded)
const stale=again.load()
again.commitLatest(d=>{d.extension.newValue=1})
assert.throws(()=>again.save(stale),/变化/)
assert.equal(again.load().extension.newValue,1)
for(const bad of [{alien:true}, {schemaVersion:-1,records:[]},'']){
 mem.set(next.KEY,bad)
 wx.getStorageInfoSync=()=>({keys:[next.KEY]})
 assert.throws(()=>again.commitLatest(d=>{d.records=[]}),/停止写入/)
 assert.equal(mem.get(next.KEY),bad)
}
again.readPhotoBase64(photo).then(data=>{
 assert.equal(data,'data:image/jpeg;base64,'+bytes.toString('base64'))
 console.log('fixture upgrade OK',root,target)
})