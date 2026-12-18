// Parse only EXIF capture time and GPS. A missing or damaged header is not a capture date.
function readMeta(buffer,today) {
  const v=new DataView(buffer), end=v.byteLength
  for(let base=0;base+8<=end;base++){
    const sig=v.getUint32(base)
    if(sig!==0x49492a00 && sig!==0x4d4d002a)continue
    try {
      const le=sig===0x49492a00
      const u16=i=>v.getUint16(base+i,le),u32=i=>v.getUint32(base+i,le)
      const dir=i=>{
        const count=u16(i),out={}
        if(count>512 || i+2+12*count>end-base)throw Error('directory')
        for(let j=0;j<count;j++){const k=i+2+12*j;out[u16(k)]=k+8}
        return out
      }
      const d=dir(u32(4)),out={}
      if(d[0x8769]){
        const e=dir(u32(d[0x8769])),entry=e[0x9003]||e[0x9004]
        if(entry){
          const start=base+u32(entry)
          const raw=String.fromCharCode(...new Uint8Array(buffer,start,19))
          const m=raw.match(/^(\d{4}):(\d\d):(\d\d) ([01]\d|2[0-3]):([0-5]\d):/)
          if(m){
            const date=m.slice(1,4).join('-')
            if(date>='1900-01-01' && date<=today && new Date(Date.UTC(+m[1],m[2]-1,+m[3])).toISOString().slice(0,10)===date){
              out.date=date;out.time=m[4]+':'+m[5]
            }
          }
        }
      }
      if(d[0x8825])try {
        const g=dir(u32(d[0x8825]))
        const coord=k=>{
          const p=u32(g[k]),q=i=>u32(p+i)/u32(p+i+4)
          const ref=String.fromCharCode(v.getUint8(base+g[k-1]))
          if(!(k===2?'NS':'EW').includes(ref))throw Error('ref')
          return (q(0)+q(8)/60+q(16)/3600)*('SW'.includes(ref)?-1:1)
        }
        const lat=coord(2),lng=coord(4)
        if(Math.abs(lat)<=90 && Math.abs(lng)<=180)out.gps=lat.toFixed(5)+', '+lng.toFixed(5)
      } catch (_) {}
      if(out.date||out.gps)return out
    } catch (_) {}
  }
  try {
    const text=new TextDecoder('latin1').decode(new Uint8Array(buffer,0,end))
    const m=text.match(/(?:CreateDate|DateCreated|ModifyDate)[^0-9]{0,24}(\d{4})[-:](\d{2})[-:](\d{2})[T ](\d{2}):(\d{2})/)
    if(m){
      const date=m[1]+'-'+m[2]+'-'+m[3]
      if(date>='1900-01-01'&&date<=today)return {date,time:m[4]+':'+m[5]}
    }
  } catch (_) {}
  return {}
}
function fileCall(op,options){
  const fs=wx.getFileSystemManager()
  return new Promise((resolve,reject)=>fs[op]({...options,success:resolve,fail:reject}))
}
async function inspect(f,today,day) {
  const path=f.tempFilePath
  let meta={},hash=''
  try {
    const stat=await fileCall('getFileInfo',{filePath:path,digestAlgorithm:'sha1'})
    hash=stat.digest||''
    const header=await fileCall('readFile',{filePath:path,position:0,length:Math.min(stat.size,4194304)})
    meta=readMeta(header.data,today)
  }catch(_){}
  return {path,hash,date:meta.date||day,time:meta.time||'',auto:!!meta.date,
    gps:meta.gps||'',keep:false,place:'',story:'',shared:false}
}
// A new JPEG contains pixels only, never the original GPS/EXIF block.
async function savePixels(path,id) {
  const canvas=await new Promise((ok,no)=>wx.createSelectorQuery().select('#pixels').node().exec(a=>a[0]?.node?ok(a[0].node):no(Error('canvas'))))
  const img=canvas.createImage()
  await new Promise((ok,no)=>{img.onload=ok;img.onerror=no;img.src=path})
  const ratio=Math.min(1,1600/Math.max(img.width,img.height))
  canvas.width=Math.max(1,Math.round(img.width*ratio))
  canvas.height=Math.max(1,Math.round(img.height*ratio))
  const ctx=canvas.getContext('2d')
  ctx.fillStyle='white';ctx.fillRect(0,0,canvas.width,canvas.height)
  ctx.drawImage(img,0,0,canvas.width,canvas.height)
  const file=await new Promise((ok,no)=>wx.canvasToTempFilePath({canvas,fileType:'jpg',quality:0.84,success:ok,fail:no}))
  canvas.width=canvas.height=1
  const dir=wx.env.USER_DATA_PATH+'/photos'
  try{wx.getFileSystemManager().mkdirSync(dir,true)}catch(_){}
  const dest=dir+'/'+id+'.jpg'
  await fileCall('copyFile',{srcPath:file.tempFilePath,destPath:dest})
  return dest
}
module.exports={readMeta,inspect,savePixels}
