const assert=require('node:assert/strict')
const fs=require('node:fs'),path=require('node:path')
const oldRoot=process.env.TINYJAR_104
if(!oldRoot)throw Error('Set TINYJAR_104 to extracted fb7c98f miniprogram')
const root=path.join(process.env.TJ_DUAL_ROOT||path.resolve(__dirname,'..'),'miniprogram')
const memory=new Map(),files=new Map()
const jpeg=fs.readFileSync(path.join(__dirname,'../tests/metadata.jpg'))
const photo='/mock/fixture.jpg'
files.set(photo,jpeg)
const wx=global.wx={
  getStorageSync:k=>structuredClone(memory.get(k)),getStorageInfoSync:()=>({keys:[...memory.keys()]}),
  setStorageSync:(k,v)=>memory.set(k,structuredClone(v)),env:{USER_DATA_PATH:'/mock'},
  getFileSystemManager:()=>({readFile({filePath,encoding,success}){success({data:files.get(filePath).toString(encoding)})}})
}
const old=require(path.join(oldRoot,'utils/store')),backup=require(path.join(oldRoot,'utils/backup'))
const next=name=>require(path.join(root,'utils',name))
const restart=()=>{
 for(const file of Object.keys(require.cache))if(file.startsWith(root+path.sep))delete require.cache[file]
 return next('store')
}
async function main(){
 assert.equal(old.VERSION,'1.0.4')
 assert.equal(require(path.join(oldRoot,'project.config.json')).appid,require(path.join(root,'project.config.json')).appid)
 const ts=Date.parse('2026-10-15T08:00:00+08:00')
 const db=old.load()
 Object.assign(db,{stage:'born',baby:{name:'Fixture',birth:'2026-10-01',ext:1},sleepingStart:ts+600000,
   lastFeedMl:150,feedPresets:[90,120,150,180],future:{value:[1,2,3]},
   reminders:[{id:'rem',time:'08:10'}],reminderDone:{rem:true},suggestionOff:{keep:true},
   vaccines:{v:{date:'2026-10-11',place:'Mock'}},vaccinePlan:{ids:['v'],region:['陕西省','西安市'],mode:'mixed'},
   checkupsDone:{c1:{date:'2026-10-11'}},customVaccines:[{id:'other',name:'sample'}],
   records:[{type:'feed',id:'f',kind:'奶粉',ml:150,ts,author:'sample'},
     {type:'diaper',id:'d',kind:'混合',ts},{type:'note',id:'n',family:false,text:'fiction',ts},
     {type:'photo',id:'p',family:false,photoId:'pic',photoPath:photo,parentId:'n',ts},
     {type:'growth',id:'g',height:60,weight:5,ts}]})
 old.save(db)
 const order=['feed','sleep','diaper']
 wx.setStorageSync('tinyjar-quick-order-v1',order)
 const before=structuredClone(memory)
 const {payload}=await backup.buildFullBackup(db,()=>old.readPhotoBase64(photo))
 const S=restart(),loaded=S.load()
 assert.equal(S.KEY,old.KEY)
 assert.deepEqual(memory,before)
 for(const key of Object.keys(db))assert.deepEqual(loaded[key],db[key],key)
 assert.deepEqual(next('quickOrder').read(),order)
 assert.equal(next('feeding').view(loaded,'local').mode,'formula')
 assert.equal(next('feeding').summary(loaded.records).ml,150)
 assert.equal(await S.readPhotoBase64(photo),'data:image/jpeg;base64,'+jpeg.toString('base64'))
 next('stageTools').change(loaded,{action:'savePump',id:'pump',ts,leftMl:50,rightMl:70,minutes:15})
 next('feeding').tick(loaded,'local','start','L',ts)
 loaded.records[0].ml=155
 loaded.records.push({id:'new',type:'feed',kind:'奶粉',ml:90,ts:ts+3600000})
 S.save(loaded)
 const repeat=restart(),after=repeat.load()
 assert.deepEqual(after,loaded)
 assert.equal(next('feeding').summary(after.records).ml,245)
 assert.equal(next('stageTools').view(after,'2026-10-15').pump.totalMl,120)
 assert.equal(after.sleepingStart,db.sleepingStart)
 const save=wx.setStorageSync
 wx.setStorageSync=()=>{throw Error('quota')}
 assert.throws(()=>repeat.commitLatest(d=>{d.records=[]}),/quota/)
 wx.setStorageSync=save
 assert.deepEqual(restart().load(),loaded)
 const deps={uid:()=> 'fresh',writePhoto:async(id,data)=>{files.set('/mock/'+id,Buffer.from(data.split(',')[1],'base64'));return '/mock/'+id},
  cleanup:async f=>files.delete(f),decodeImage:async f=>{assert.deepEqual(files.get(f),jpeg);return true}}
 const B=next('backup')
 await assert.rejects(B.restoreBackup(payload,{...deps,commit(){throw Error('conflict')}}),/conflict/)
 assert(!files.has('/mock/fresh'))
 let restored
 await B.restoreBackup(payload,{...deps,commit:d=>{restored=d}})
 assert.equal(restored.records[3].photoPath,'/mock/fresh')
 assert.equal(restored.records[3].parentId,'n')
 assert.equal(restored.records[3].family,false)
 assert.deepEqual(files.get('/mock/fresh'),jpeg)
 assert.deepEqual(restart().load(),loaded)
 console.log('PASS 1.0.4 in-place, restart, mutation, repeated upgrade, quota, backup rollback, JPEG bytes and ownership')
}
main().catch(e=>{console.error(e);process.exitCode=1})