const dayStart=t=>Math.floor((t+28800000)/86400000)*86400000-28800000
// Validate again on the server. Never persist arbitrary record properties.
function clean(input,from,now){
  if(!input||!Array.isArray(input.rows)||input.rows.length>500)throw Error('invalid')
  const time=t=>Number.isSafeInteger(t)&&t>=from&&t<=now
  const rows=input.rows.map(r=>{
    if(!time(r.ts))throw Error('time')
    const out={ts:r.ts,type:r.type}
    if(r.type==='feed'&&['母乳瓶喂','混合喂养'].includes(r.kind)){
      out.kind=r.kind
      if(r.ml!=null){
        if(!Number.isInteger(r.ml)||r.ml<=0||r.ml>40000)throw Error('quantity')
        out.ml=r.ml
      }
      if(r.kind==='混合喂养'&&r.minutes!=null){
        if(!Number.isFinite(r.minutes)||r.minutes<=0||r.minutes>14400)throw Error('quantity')
        out.minutes=r.minutes
      }
      if(!out.ml&&!out.minutes)throw Error('quantity')
    }else if(r.type==='feed'&&['母乳','奶粉'].includes(r.kind)){
      out.kind=r.kind
      const k=r.kind==='母乳'?'minutes':'ml'
      if(r[k]!=null){
        if(!Number.isFinite(r[k])||r[k]<0||r[k]>10000)throw Error('quantity')
        out[k]=r[k]
      }
    }else if(r.type==='diaper'&&['尿','便','混合'].includes(r.kind))out.kind=r.kind
    else if(r.type==='sleep'&&Number.isFinite(r.minutes)&&r.minutes>=0&&r.minutes<=1440)out.minutes=r.minutes
    else throw Error('type')
    return out
  })
  if(input.sleeping!=null&&!time(input.sleeping))throw Error('sleep')
  return {rows,sleeping:input.sleeping??null}
}
module.exports={clean,dayStart}
