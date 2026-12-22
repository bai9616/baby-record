const assert = require('node:assert/strict')
const B = require('../miniprogram/utils/backup')
const png = name => 'data:image/png;base64,' + require('fs').readFileSync(require.resolve('../miniprogram/images/tab-'+name+'.png'),'base64')
const images = {a:png('record'),b:png('journey')}
const db = {records:[{id:'c',type:'checkup',ts:1}, ...['a','b'].map((id,i)=>({id,type:'photo',parentId:'c',ts:i+2,photoId:'p',photoPath:id}))]}
async function test(){
  const build = data => B.buildFullBackup(data,async path=>images[path])
  for(const records of [db.records,db.records.slice().reverse()]){
    assert.equal((await build({records})).payload.meta.complete,false)
    assert.throws(()=>B.validateBackup({db:{records},photos:{p:images.a},meta:{complete:true}}),/冲突/)
  }
  assert.equal((await build({records:[{id:'x',type:'photo',ts:1}]})).payload.meta.complete,false)
  assert.throws(()=>B.inspectBackup(db),{code:'PHOTO_CONFLICT'})
  const [,a,b]=db.records
  b.photoPath='a'
  const info=B.inspectBackup(db)
  assert.deepEqual([info.recordCount,info.referenceCount,info.fileCount],[3,2,1])
  b.photoId='q'
  const shared=(await build(db)).payload
  assert.deepEqual(Object.keys(shared.photos),['p','q'])
  assert.equal(B.verifyPhotoManifest(shared).fileCount,1)
  shared.photos.q=images.b
  assert.throws(()=>B.verifyPhotoManifest(shared),{code:'FILE_INCOMPLETE'})
  b.photoPath='b'
  const full=(await build(db)).payload
  assert.equal(B.verifyPhotoManifest(full).fileCount,2)
  for(const photos of [{p:images.a},{...full.photos,extra:images.a}])
    assert.throws(()=>B.verifyPhotoManifest({...full,photos}),{code:'FILE_INCOMPLETE'})
  full.meta.expected=1
  assert.throws(()=>B.verifyPhotoManifest(full),{code:'FILE_INCOMPLETE'})
  let writes=0
  await assert.rejects(B.restoreBackup(full,{writePhoto(){writes++},commit(){writes++}}),{code:'FILE_INCOMPLETE'})
  assert.equal(writes,0)
  assert.equal(B.verifyPhotoManifest({db,photos:full.photos}).fileCount,2)
  const pending=build(db)
  a.family=true
  assert.equal((await pending).payload.meta.complete,false)
  console.log('R-046 A1 OK')
}
test().catch(e=>{console.error(e);process.exitCode=1})
