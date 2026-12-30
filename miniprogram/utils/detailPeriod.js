const X=require('./r045')
const pad=n=>String(n).padStart(2,'0')
function day(t){
  const d=new Date(t)
  return [d.getFullYear(),pad(d.getMonth()+1),pad(d.getDate())].join('-')
}
function range(base,period){
  const start=new Date(base+'T00:00:00')
  const end=new Date(start)
  if(period==='week'){
    start.setDate(start.getDate()-(start.getDay()+6)%7)
    end.setTime(start.getTime());end.setDate(end.getDate()+6)
  }else if(period==='month'){
    start.setDate(1);end.setMonth(end.getMonth()+1,0)
  }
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
module.exports={range,trend}
