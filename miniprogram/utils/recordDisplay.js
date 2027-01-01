const fmt=n=>{
  const v=Math.max(0,Math.floor(Number(n)||0)),h=Math.floor(v/60),m=v%60
  return h?h+'小时'+(m?m+'分':''):m+'分钟'
}
function recent(rows,now,time,describe){
  const list=rows.filter(r=>!r.review&&!r.deleted&&r.ts<=now).sort((a,b)=>b.ts-a.ts)
  const feeds=list.filter(r=>['milk','feeding','breast','readyMilk','expressed'].includes(r.type))
  const feed=feeds[0],diaper=list.find(r=>r.type==='diaper'),sleep=list.find(r=>r.type==='sleep')
  const ago=t=>fmt((now-t)/60000)+'前'
  const label=r=>r?time(r.ts)+' · '+describe(r)+' · '+ago(r.ts):'暂无'
  const formula=feed?.type==='milk'?feed.value:feed?.type==='feeding'&&feed.items.some(i=>i.method==='formula')?
    feed.items.filter(i=>i.method==='formula').reduce((n,i)=>n+i.ml,0):0
  return {lastFeed:label(feed),lastFeedMl:formula>0&&formula<=2000?formula:0,
    lastDiaperText:label(diaper),lastSleepText:sleep?.end?time(sleep.end)+' · '+ago(sleep.end):'暂无',
    feedGap:feeds[1]?fmt((feed.ts-feeds[1].ts)/60000):''}
}
module.exports={fmt,recent}
