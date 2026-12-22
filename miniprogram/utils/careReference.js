// 仅统计本机历史记录；不推算摄入目标。
function review(db,now=Date.now()){
 const end=new Date(now),start=new Date(now)
 start.setDate(start.getDate()-6);start.setHours(0,0,0,0)
 const valid=db.records.filter(r=>Number.isFinite(r.ts)&&r.ts<=now)
 const milk=valid.filter(r=>r.ts>=+start&&r.type==='feed'&&['奶粉','母乳'].includes(r.kind)).sort((a,b)=>a.ts-b.ts)
 const bottle=milk.filter(r=>r.kind==='奶粉')
 const measured=bottle.filter(r=>!r.mlMissing&&Number(r.ml)>0&&Number(r.ml)<=1000)
 const values=measured.map(r=>Number(r.ml))
 const weight=valid.filter(r=>r.type==='growth'&&Number.isFinite(+r.weight)&&+r.weight>0).sort((a,b)=>b.ts-a.ts)[0]
 const birth=db.baby&&db.baby.birth
 let age='月龄未填'
 if(/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(birth)){
   const [y,m,d]=birth.split('-').map(Number)
   const b=new Date(y,m-1,d)
   if(b<=end&&b.getDate()===d&&b.getMonth()===m-1){
     const month=(end.getFullYear()-y)*12+end.getMonth()-m+1
     const last=new Date(end.getFullYear(),end.getMonth()+1,0).getDate()
     age=(month-(end.getDate()<Math.min(last,d)?1:0))+' 月龄'
   }
 }
 const gap=milk.length<2?null:Math.round((milk[milk.length-1].ts-milk[0].ts)/60000/(milk.length-1))
 const counts=new Map()
 for(const v of values.slice().reverse())counts.set(v,(counts.get(v)||0)+1)
 const common=Array.from(counts.keys()).sort((a,b)=>counts.get(b)-counts.get(a)).slice(0,4)
 const date=weight&&new Date(weight.ts)
 return {age,weight:weight?weight.weight+' kg（'+date.getFullYear()+'/'+(date.getMonth()+1)+'/'+date.getDate()+'）':'体重未填',
 count:values.length,average:values.length?Math.round(values.reduce((a,b)=>a+b,0)/values.length):null,
 breast:milk.length-bottle.length,missing:bottle.length-values.length,gap,common}
}
function overlap(options){
 const checked=options.filter(o=>o.checked||o.locked)
 if(!checked.some(o=>o.id==='opt_five'))return ''
 const matches=checked.filter(o=>/^(dtap[1-5]|ipv[12]|bopv[34]|opt_(ipv|hib|four))$/.test(o.id))
 if(!matches.length)return '五联包含百白破、灭活脊灰和 Hib 成分。请按接种证核对剂次。'
 return '五联与以下项目有共同预防成分：'+matches.map(o=>o.name+(o.locked?'（已接种）':'')).join('、')+'。不同剂次不一定重复，请让接种门诊核对。不会自动取消或抵扣。'
}
module.exports={review,overlap}
