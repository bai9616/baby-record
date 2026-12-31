// Only the display total includes an active interval. Never write a synthetic sleep.
module.exports=function liveSleep(completed,start,day,now=Date.now(),midnight=Date.parse(day+'T00:00:00')){
  if(!Number.isFinite(start)||start<=0||!Number.isFinite(midnight))return completed
  const overlap=Math.max(0,Math.min(now,midnight+86400000)-Math.max(start,midnight))
  return completed+Math.floor(overlap/60000)
}
