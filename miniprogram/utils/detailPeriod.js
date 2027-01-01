const X=require('./r045')
const pad=n=>String(n).padStart(2,'0')
function day(t){
  const d=new Date(t)
  return [d.getFullYear(),pad(d.getMonth()+1),pad(d.getDate())].join('-')
}
function range(base,period){
  const start=new Date(base+'T00:00:00')
  const end=new Date(start)
  if(period==='week')start.setDate(start.getDate()-6)
  if(period==='month')start.setDate(1)
  return {period,fromDate:day(start),toDate:day(end),fromTime:'00:00',toTime:'23:59',expanded:false}
}
// Use the same half-open intervals as the detail rows, including partial sleep.
function trend(records,type,from,to){
  const rows=[]
  const d=new Date(from)
  d.setHours(0,0,0,0)
  const step=Math.max(1,Math.ceil((to-d.getTime())/(31*86400000)))
  let max=1
  while(d.getTime()<to){
    const start=d.getTime()
    d.setDate(d.getDate()+step)
    const end=Math.min(to,d.getTime())
    const s=X.categoryDetail(records,type,Math.max(from,start),end).stats
    const a=type==='feed'?s.ml:type==='sleep'?s.sleepMin:s.urine+s.mixed
    const b=type==='diaper'?s.stool+s.mixed:0
    max=Math.max(max,a+b)
    rows.push({date:day(start),label:day(start).slice(5)+(step>1?' 至 '+day(end-1).slice(5):''),a,b})
  }
  return rows.map(r=>({...r,left:100*r.a/max,right:100*r.b/max}))
}
function graph(rows,type){
  const hrs=Array(24).fill(0),days=new Map()
  for(const r of rows){
    const t=r.ts??r.startTs
    const val=type==='feed'?(r.kind==='喝水'||r.kind==='辅食'?0:r.items?r.items.reduce((n,x)=>n+(x.ml||0),0):r.mlMissing?0:r.ml||0):
      type==='diaper'?1:r.clippedMin??r.durationMin
    if(!Number.isFinite(t)||!(val>0))continue
    const key=day(t)
    days.set(key,(days.get(key)||0)+val)
    hrs[new Date(t).getHours()]+=val
  }
  const top=Math.max(1,...hrs),max=Math.max(1,...days.values())
  const hours=hrs.map((value,i)=>{
    const x=14+312*i/23,y=96-value/top*78,dy=((hrs[i-1]||0)-value)/top*78
    return {value,x,y,width:Math.hypot(312/23,dy),angle:Math.atan2(dy,312/23)*180/Math.PI,
      label:i%6?'':i+'时'}
  })
  const bars=Array.from(days).sort(([a],[b])=>a.localeCompare(b)).map(([date,value])=>({date:date.slice(5),value,height:Math.max(8,72*value/max)}))
  return {hours,bars}
}
module.exports={range,trend,graph}
