const iso=t=>new Date(t+28800000).toISOString().slice(0,19)+'+08:00'
const minutes=t=>Math.round(t/60000)
const kinds={milk:'奶粉',breast:'亲喂',expressed:'母乳瓶喂',readyMilk:'水奶',water:'喝水',food:'辅食'}
function project(g,m,now){
  const date=iso(now).slice(0,10),start=Date.parse(date+'T00:00:00+08:00')
  const from=g.consent?.at??m.from
  if(!Number.isSafeInteger(from))throw Error('range')
  const summary={feedMl:0,feedCount:0,feedUnknown:0,waterMl:0,waterCount:0,diaperCount:0,peeCount:0,poopCount:0,sleepMinutes:0,sleepCount:0}
  const rows=g.rows.filter(r=>r&&!r.deleted&&!r.review&&!r.private&&!r.personal&&!r.local&&
    (!r.scope||r.scope==='family')&&(!r.visibility||r.visibility==='family')&&
    Number.isSafeInteger(r.ts)&&r.ts>=from&&r.ts<=now).sort((a,b)=>b.ts-a.ts)
  const records=[]
  let sleeping=null,lastDiaper=null,lastFeed=null,previous=null,sleep=0
  for(const r of rows){
    const at=iso(r.ts),today=r.ts>=start
    const amount=Number.isSafeInteger(r.value)&&r.value>0?r.value:null
    if(r.type==='sleep'){
      const end=r.end===null?now:r.end
      if(!Number.isSafeInteger(end)||end<=start||end<r.ts||end>now)continue
      const ms=end-Math.max(start,r.ts)
      if(r.end===null)sleeping={since:at}
      sleep+=ms
      summary.sleepCount++
      records.push({at,type:'sleep',minutes:minutes(ms)})
    }else if(r.type==='diaper'&&['混合','尿湿','便便'].includes(r.value)){
      lastDiaper??={at,kind:r.value}
      if(!today)continue
      summary.diaperCount++
      if(r.value!=='便便')summary.peeCount++
      if(r.value!=='尿湿')summary.poopCount++
      records.push({at,type:'diaper',kind:r.value})
    }else if(['water','food'].includes(r.type)){
      if(!today)continue
      if(r.type==='water'){summary.waterCount++;summary.waterMl+=amount||0}
      records.push({at,type:r.type,kind:kinds[r.type],amountMl:amount})
    }else if(['milk','readyMilk','expressed','breast','feeding'].includes(r.type)){
      const entry={at,kind:kinds[r.type]}
      if(r.type==='feeding'){
        if(!Array.isArray(r.items)||!r.items.length)continue
        const methods={direct:'亲喂',formula:'奶粉',bottle:'母乳瓶喂'}
        entry.kind=[...new Set(r.items.map(i=>methods[i.method]).filter(Boolean))].join('、')
        let ms=0,ml=0
        for(const i of r.items){
          if(i.method==='direct'&&Number.isSafeInteger(i.leftMs+i.rightMs))ms+=i.leftMs+i.rightMs
          if(['formula','bottle'].includes(i.method)&&Number.isSafeInteger(i.ml))ml+=i.ml
        }
        if(ms)entry.minutes=minutes(ms)
        if(ml)entry.amountMl=ml
      }else if(r.type==='breast')entry.minutes=amount
      else entry.amountMl=amount
      if(!lastFeed){lastFeed={...entry,prevIntervalMinutes:null};previous=r.ts}
      else if(lastFeed.prevIntervalMinutes===null)lastFeed.prevIntervalMinutes=minutes(previous-r.ts)
      if(!today)continue
      summary.feedCount++
      summary.feedMl+=entry.amountMl||0
      if(entry.amountMl===null)summary.feedUnknown++
      records.push({type:'feed',...entry})
    }
  }
  summary.sleepMinutes=minutes(sleep)
  const name=g.baby.name
  return {date,babyNickname:typeof name==='string'&&!/[:\/]/.test(name)?name.slice(0,20):'',roleLabel:'可记录',summary,lastFeed,lastDiaper,sleeping,
    todos:null,todosLeft:null,records:records.slice(0,200),truncated:records.length>200}
}
module.exports={project,iso}
