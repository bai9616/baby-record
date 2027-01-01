// Receives only dates and groups already visible in the current stage.
function calendar(month,dates,groups,filter,selected,today){
  const first=new Date(month+'-01T00:00:00')
  const last=new Date(first.getFullYear(),first.getMonth()+1,0).getDate()
  const available=new Set(dates), cells=[], matches=[]
  for(let i=0;i<(first.getDay()+6)%7;i++)cells.push({date:'pad'+i})
  for(let i=1;i<=last;i++){
    const date=month+'-'+String(i).padStart(2,'0')
    const g=available.has(date)&&groups[date]
    const flags=g?{watch:!!g.watch?.length,todo:!!g.tasks?.length,photo:!!(g.pics.length||g.entries.some(e=>e.photos?.length)),
      record:!!(g.entries.length||g.logs.length||g.milestones.length),plan:!!g.plans.length}:{}
    const show=g&&(!filter||flags[filter])
    cells.push({date,num:i,marked:!!show,today:!selected&&date===today,selected:date===selected,...(show?(filter?{[filter]:true}:flags):{})})
    if(show&&(!selected||date===selected))matches.unshift(date)
  }
  return {cells,matches}
}
module.exports=calendar

// Only dates already allowed by the stage and date selection enter this list.
module.exports.agenda=function agenda(dates,groups,filter){
  const result=[]
  for(const [kind,title,key] of [['todo','待办','tasks'],['plan','疫苗','plans'],['watch','接种当天观察','watch']]){
    if(filter&&filter!==kind)continue
    const rows=[]
    for(const date of dates.slice().sort()){
      const source=(groups[date][key]||[]).slice()
      if(kind==='todo')source.sort((a,b)=>String(a.time).localeCompare(String(b.time)))
      for(const item of source)rows.push({date,...(kind==='todo'&&item.id?{id:item.id}:{}),text:kind==='todo'?(item.done?'✓ ':'')+(item.time||'')+' '+item.title:kind==='watch'?item.name:item})
    }
    if(rows.length)result.push({kind,title,rows})
  }
  return result
}

// 同日仅调整显示顺序，保留护理明细的原始索引。
module.exports.displayOrder = function (time, photo) {
  const match = /^(\d{1,2}):(\d{2})/.exec(time || '')
  const minutes = match ? Number(match[1])*60 + Number(match[2]) : -1
  return (photo ? 1 : 1442) + 1439 - minutes
}
