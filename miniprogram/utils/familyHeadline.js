const T=require('./photoTimeline')
function headline(db,name,today){
  const birth=db.baby?.birth
  let age=''
  if(db.stage==='prep')age='备孕中'
  else if(db.stage==='preg'&&T.isDate(db.due)){
    const weeks=Math.floor(40-(Date.parse(db.due)-Date.parse(today))/604800000)
    if(weeks>=0)age='孕'+weeks+'周'
  }else if(T.isDate(birth)&&birth<=today){
    const days=Math.round((Date.parse(today)-Date.parse(birth))/86400000)
    const months=T.fullMonths(birth,today)
    const rest=Math.round((Date.parse(today)-Date.parse(T.addMonths(birth,months)))/86400000)
    if(days===0)age='出生当天'
    else if(!months)age='出生第'+(days+1)+'天'
    else if(months<12)age=months+'个月'+(rest?rest+'天':'')
    else age=Math.floor(months/12)+'岁'+(months%12?months%12+'个月':'')
  }
  // Keep the age visible even when the display name is unusually long. The stored name is never changed.
  const label=String(name||db.baby?.name||'')
  const chars=Array.from(label)
  return [age&&chars.length>8?chars.slice(0,8).join('')+'…':label,age].filter(Boolean).join(' · ')
}
module.exports=function(name){
  try{const S=require('./store');return headline(S.load(),name,S.todayStr())}
  catch(_){return name||''}
}
module.exports.format=headline
