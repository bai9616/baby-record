const assert=require('node:assert/strict')
let db,fail=false
const mem=new Map()
global.wx={getStorageSync:k=>k==='baby-record-v1'?structuredClone(db):'',setStorageSync(k,d){if(fail)throw Error('quota');db=structuredClone(d)},env:{USER_DATA_PATH:'/mock'},getImageInfo:o=>o.success({width:1,height:1}),getFileSystemManager:()=>({
 mkdirSync(){},writeFile(o){mem.set(o.filePath,o.data);o.success()},readFile(o){o.success({data:mem.get(o.filePath)})},unlink(o){mem.delete(o.filePath);o.success()}
})}
const S=require('../miniprogram/utils/store'),B=require('../miniprogram/utils/backup'),V=require('../miniprogram/utils/vault')
;(async()=>{
 db=S.load()
 const base=V.fingerprint(db)
 const src={...db,baby:{name:'虚构👶',birth:'2025-01-01'},records:[{id:'a',ts:1000,type:'photo',photoPath:'old',photoId:'x',family:false}],extension:42}
 const data='data:image/jpeg;base64,'+require('fs').readFileSync(__dirname+'/metadata.jpg').toString('base64')
 const {payload}=await B.buildFullBackup(src,async()=>data)
 const pw='test-password'
 const raw=await V.seal(payload,pw,async n=>require('crypto').randomBytes(n))
 const p=await V.open(raw,pw)
 assert.deepEqual(p.db,src)
 await V.stage(p,base,false,()=>true)
 assert.equal(mem.size,0)
 assert.equal(db.records.length,0)
 fail=true
 await assert.rejects(V.stage(p,base,true,()=>true),/quota/)
 fail=false
 assert.equal(mem.size,0)
 await V.stage(p,base,true,()=>true)
 assert.equal(db.extension,42)
 assert.equal(mem.size,1)
 await assert.rejects(V.stage(p,base,true,()=>true),/变化/)
 new Uint8Array(raw)[raw.byteLength-1]^=1
 await assert.rejects(V.open(raw,pw),/损坏/)
 console.log('vault OK')
})().catch(e=>{console.error(e);process.exitCode=1})
