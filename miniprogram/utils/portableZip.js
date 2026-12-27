/** One stored entry. Only accept our exact container. No extraction paths or inflating untrusted data. */
const filename='TinyJar.tjar'
const n=filename.length,start=30+n
const table=new Uint32Array(256)
for(let i=0;i<256;i++){
  let c=i
  for(let j=0;j<8;j++)c=(c&1)?(0xedb88320^(c>>>1)):c>>>1
  table[i]=c
}
function crc(bytes){
  let c=-1
  for(let i=0;i<bytes.length;i++)c=(c>>>8)^table[(c^bytes[i])&255]
  return (c^-1)>>>0
}
function pack(raw){
  const size=raw.byteLength,cd=start+size,end=cd+46+n
  const bytes=new Uint8Array(end+22),v=new DataView(bytes.buffer)
  const word=(i,x)=>v.setUint16(i,x,true),num=(i,x)=>v.setUint32(i,x,true)
  num(0,0x04034b50);word(4,20);word(12,33)
  num(14,crc(new Uint8Array(raw)));num(18,size);num(22,size);word(26,n)
  for(let i=0;i<n;i++)bytes[30+i]=filename.charCodeAt(i)
  bytes.set(new Uint8Array(raw),start)
  num(cd,0x02014b50);word(cd+4,20)
  bytes.set(bytes.subarray(4,30),cd+6)
  bytes.set(bytes.subarray(30,start),cd+46)
  num(end,0x06054b50);word(end+8,1);word(end+10,1)
  num(end+12,46+n);num(end+16,cd)
  return bytes.buffer
}
function unpack(buf){
  const b=new Uint8Array(buf)
  if(b[0]!==80||b[1]!==75)return buf
  const bad=()=>{throw Error('备份 ZIP 不完整或格式不支持，请选择原始分卷')}
  if(b.length<start+46+n+22)bad()
  const v=new DataView(buf),num=i=>v.getUint32(i,true),word=i=>v.getUint16(i,true)
  const size=num(18),cd=start+size,end=cd+46+n
  if(end+22!==b.length||num(0)!==0x04034b50||num(6)!==0||num(22)!==size||
    num(26)!==n||num(cd)!==0x02014b50||num(cd+32)||num(cd+42)||
    num(end)!==0x06054b50||num(end+4)||num(end+8)!==65537||num(end+12)!==46+n||
    num(end+16)!==cd||word(end+20))bad()
  for(let i=0;i<26;i++)if(b[4+i]!==b[cd+6+i])bad()
  for(let i=0;i<n;i++)if(b[30+i]!==filename.charCodeAt(i)||b[cd+46+i]!==b[30+i])bad()
  if(crc(b.subarray(start,cd))!==num(14))bad()
  return buf.slice(start,cd)
}
module.exports={pack,unpack}
