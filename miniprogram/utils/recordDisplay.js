const fmt=n=>{
  const v=Math.max(0,Math.floor(Number(n)||0)),h=Math.floor(v/60),m=v%60
  return h?h+'小时'+(m?m+'分':''):m+'分钟'
}
function repeatOf(r){
 if(!r||r.mlMissing)return null
 let kind,amount
 if(r.items){
   if(r.items.length!==1)return null
   const item=r.items[0]
   kind={formula:'奶粉',bottle:'母乳瓶喂',direct:'母乳'}[item.method]
   amount=kind==='母乳'?Math.round(((item.leftMs||0)+(item.rightMs||0))/60000):item.ml
 }else if(r.type==='feed'){kind=r.kind;amount=kind==='母乳'?r.minutes:r.ml}
 else {kind={milk:'奶粉',expressed:'母乳瓶喂',readyMilk:'水奶',breast:'母乳'}[r.type];amount=r.value}
 if(!['奶粉','母乳瓶喂','水奶','母乳'].includes(kind)||!(Number(amount)>0)||Number(amount)>2000)return null
 return {kind,amount:Number(amount),unit:kind==='母乳'?'分钟':'ml'}
}
function recent(rows,now,time,describe){
  const list=rows.filter(r=>!r.review&&!r.deleted&&r.ts<=now).sort((a,b)=>b.ts-a.ts)
  const feeds=list.filter(r=>['milk','feeding','breast','readyMilk','expressed'].includes(r.type))
  const feed=feeds[0],diaper=list.find(r=>r.type==='diaper'),sleep=list.find(r=>r.type==='sleep')
  const ago=t=>fmt((now-t)/60000)+'前'
  const label=r=>r?time(r.ts)+' · '+describe(r)+' · '+ago(r.ts):'暂无'
  const formula=feed?.type==='milk'?feed.value:feed?.type==='feeding'&&feed.items.some(i=>i.method==='formula')?
    feed.items.filter(i=>i.method==='formula').reduce((n,i)=>n+i.ml,0):0
  return {repeatFeed:repeatOf(feed),lastFeedShort:feed?time(feed.ts)+' · '+describe(feed):'未登记',lastDiaperShort:diaper?time(diaper.ts)+' · '+describe(diaper).replace(/^尿布\s*·\s*/,''):'未登记',lastSleepShort:sleep?.end?time(sleep.end)+'醒 · '+fmt((sleep.end-sleep.ts)/60000):'未登记',lastFeed:label(feed),lastFeedMl:formula>0&&formula<=2000?formula:0,
    lastDiaperText:label(diaper),lastSleepText:sleep?.end?time(sleep.end)+' · '+ago(sleep.end):'暂无',
    feedGap:feeds[1]?fmt((feed.ts-feeds[1].ts)/60000):''}
}
module.exports={fmt,recent,repeatOf}
