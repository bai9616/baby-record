// Display projection only. Never insert these rows into the sync map or outbox.
function rows(db,remote,excluded=new Set()){
  const seen=new Set(remote.map(x=>x.id))
  const result=[]
  for(const [i,r] of db.records.entries()){
    if(!['feed','diaper','sleep'].includes(r.type)||!Number.isFinite(r.ts))continue
    if(excluded.has(r.id||'legacy:'+i))continue
    const id=r.id?'private:'+r.id:'legacy:'+i
    if(seen.has(id))continue
    seen.add(id)
    const row={id,local:true,name:'仅自己',ts:r.ts,type:r.type}
    if(r.type==='feed'&&r.items){
      row.type='feeding'
      row.items=require('../../utils/feeding').clean(r.items)
    }else if(r.type==='feed'){
      const breast=r.kind==='母乳'
      row.type=breast?'breast':r.kind==='辅食'?'food':'milk'
      row.value=breast?Number(r.minutes)||0:row.type==='food'?r.food||'':!r.mlMissing&&Number(r.ml)>0?Number(r.ml):null
    }else if(r.type==='sleep'){
      row.ts=r.startTs||r.ts
      row.end=r.endTs||row.ts+(Number(r.minutes)||0)*60000
      if(!r.endTs)row.legacyMinutes=Number(r.minutes)||0
    }else row.value=r.kind||'尿布'
    result.push(row)
  }
  if(db.sleepingStart)result.push({id:'timer:private',local:true,name:'仅自己',type:'sleep',ts:db.sleepingStart})
  return result
}
module.exports=rows
