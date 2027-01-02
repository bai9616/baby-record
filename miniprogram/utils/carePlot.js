const D=require('./supplements'),fmt=require('./recordDisplay').fmt
const palette=['#a44230','#207466','#7560ab','#ad702b','#34689a','#a95385']
function plot(rows,type,from,to,period){
  const segments=[],series=new Map()
  const hourly=period==='day'
  const labels=hourly?Array.from({length:24},(_,i)=>String(i).padStart(2,'0')):[]
  function add(label,t,value){
    const key=hourly?D.time(t).slice(0,2):D.day(t)
    if(!series.has(label))series.set(label,new Map())
    const map=series.get(label)
    map.set(key,(map.get(key)||0)+value)
  }
  const doses=new Map()
  if(type==='supp')for(const r of rows){
    const value=r.qty+r.unit
    doses.set(r.name,doses.has(r.name)&&doses.get(r.name)!==value?null:value)
  }
  for(const r of rows){
    if(type==='sleep'){
      const begin=Math.max(from,r.startTs),end=Math.min(to,r.endTs)
      if(!(begin<end))continue
      if(hourly)segments.push({left:(begin-from)/864000,width:(end-begin)/864000,
        text:D.time(begin)+'–'+(end===to?'24:00':D.time(end))+' · '+fmt((r.live?Math.floor:Math.round)((end-begin)/60000))})
      else for(let t=begin;t<end;){
        const next=Math.min(end,D.stamp(D.day(t))+86400000)
        const round=r.live?Math.floor:Math.round
        add('睡眠',t,round((next-begin)/60000)-round((t-begin)/60000))
        t=next
      }
    }else if(type==='diaper'){
      add('小便',r.ts,Number(['尿','尿湿','混合'].includes(r.kind)))
      add('大便',r.ts,Number(['便','便便','混合'].includes(r.kind)))
    }else if(type==='supp'){
      const sameDose=doses.get(r.name)!==null
      add(r.name+(sameDose?' · '+r.qty+r.unit:' · 次'),r.ts,1)
    }
    else if(!['喝水','辅食'].includes(r.kind)){
      const ml=r.items?require('./feeding').summary([{...r,type:'feed'}]).ml:r.mlMissing?0:r.ml
      add('奶量 ml',r.ts,Number(ml)||0)
    }
  }
  if(!hourly&&to-from<=366*86400000){
    for(let t=D.stamp(D.day(from));t<to;t+=86400000)if([...series.values()].some(map=>(map.get(D.day(t))||0)>0)) labels.push(D.day(t))
  }else if(!hourly)labels.push(...Array.from(new Set(Array.from(series.values()).flatMap(m=>Array.from(m.keys())))).sort())
  const names=Array.from(series.keys())
  let max=1
  for(const map of series.values())for(const v of map.values())max=Math.max(max,v)
  const step=Math.max(type==='sleep'?108:58,32*names.length)
  const tracks=names.map((name,i)=>{
    const map=series.get(name),color=palette[i%palette.length]
    const points=labels.map((d,k)=>{
      const n=map.get(d)||0,prev=map.get(labels[k-1])||0
      const dy=(prev-n)*94/max
      return {n,text:type==='sleep'?fmt(n):String(n),height:n*94/max,
        x:step*(k+0.5),offset:step*(k+0.5)+(i-(names.length-1)/2)*26,
        len:Math.hypot(step,dy),angle:Math.atan2(dy,step)*180/Math.PI}
    })
    return {name,color,points}
  })
  return {tracks,segments,step,width:step*labels.length,labels:labels.map(x=>hourly?x+'时':x.slice(5))}
}
module.exports=plot
