const F=require('./familySync')
const DAY=86400000
const date=t=>new Date(t+28800000).toISOString().slice(0,10)
function project(db,day){
 const end=day+DAY
 const rows=F.project(db,day,end-1).rows.filter(r=>r.type!=='sleep')
 for(const r of db.records){
   if(r.type!=='sleep')continue
   const start=r.startTs||r.ts,stop=r.endTs||start+Number(r.minutes)*60000
   const ts=Math.max(day,start),ms=Math.min(stop,end)-ts
   if(ms>0)rows.push({type:'sleep',ts,minutes:Math.floor(ms/60000)})
 }
 return {rows:rows.sort((a,b)=>b.ts-a.ts),sleeping:null}
}
function describe(rows){
 return rows.slice().sort((a,b)=>b.ts-a.ts).map(r=>{
   const time=new Date(r.ts+28800000).toISOString().slice(11,16)
   const title=r.type==='sleep'?'睡眠 '+r.minutes+' 分钟':r.type==='diaper'?'尿布 · '+r.kind:r.kind+(r.ml?' '+r.ml+' ml':r.minutes?' '+r.minutes+' 分钟':' · 未记量')
   return time+'　'+title+(r.shared?' · 共同记录':'')
 })
}
module.exports={project,date,describe,DAY}
