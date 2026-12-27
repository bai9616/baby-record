const assert=require('node:assert/strict')
const P=require('../miniprogram/utils/photo')
const chunk=4*1024*1024
async function inspect(bytes,fail=false){
  global.wx={getFileSystemManager:()=>({
    readFile({position=0,length=bytes.length,success,fail:reject}){
      if(fail)return reject({})
      success({data:Uint8Array.from(bytes.subarray(position,position+length)).buffer})
    }
  })}
  return P.inspect({size:bytes.length,tempFilePath:'fixture'},'2026-12-27','相册')
}
async function test(){
  // Big-endian EXIF with IFD before the overlap and value in the next block.
  const b=Buffer.alloc(chunk+128)
  b.writeUInt32BE(20);b.write('ftypheic',4);b.write('heic',16)
  const t=b.subarray(chunk-80000)
  t.write('MM');t.writeUInt16BE(42,2);t.writeUInt32BE(8,4)
  t.writeUInt16BE(1,8);t.writeUInt16BE(0x8769,10);t.writeUInt16BE(4,12)
  t.writeUInt32BE(1,14);t.writeUInt32BE(26,18)
  t.writeUInt16BE(1,26);t.writeUInt16BE(0x9003,28);t.writeUInt16BE(2,30)
  t.writeUInt32BE(20,32);t.writeUInt32BE(80030,36);t.write('2026:10:02 23:58:19',80030)
  let r=await inspect(b)
  assert.deepEqual([r.ready,r.date,r.time],[true,'2026-10-02','23:58'])
  const flat=Buffer.from(t.subarray(0,80))
  flat.writeUInt32BE(26,4);flat.writeUInt32BE(52,36);flat.write('2026:10:02 23:58:19',52)
  assert.equal((await inspect(flat)).time,'23:58')
  flat.writeUInt16BE(0x132,28)
  assert.equal((await inspect(flat)).ready,false)
  const iptc=Buffer.from([255,216,255,237,0,26,28,2,55,0,8,...Buffer.from('20261013'),28,2,60,0,6,...Buffer.from('150600'),255,217])
  r=await inspect(iptc)
  assert.deepEqual([r.ready,r.date,r.time],[false,'2026-10-13','15:06'])
  const jpeg=Buffer.from([255,216,255,217])
  r=await inspect(jpeg)
  assert.equal(r.ready,false);assert.match(r.report,/JPEG · 已读 4\/4/)
  assert.match((await inspect(jpeg,true)).report,/读取失败/)
  console.log('Photo metadata boundary and diagnostics OK')
}
test().catch(e=>{console.error(e);process.exitCode=1})
