const auth=require('./session')
let cache=null
async function load(state,me,valid){
  if(!me.past?.live){cache=null;state.history=null;return}
  const batch=me.past.id
  if(state.history?.batch===batch&&state.history.scope===me.scope)return
  const records=[],seen=new Set()
  // Reuse only after a fresh server status for this session and permission epoch.
  const token=auth.token()
  if(cache&&cache.token===token&&cache.batch===batch&&cache.scope===me.scope){
    state.history=cache
    return
  }
  for(let page=0;page<me.past.pages;page+=4){
    if(!valid())return
    const parts=await Promise.all(Array.from({length:Math.min(4,me.past.pages-page)},(_,i)=>
      auth.request('pastRead',{batch,page:page+i,scope:me.scope})))
    if(!valid())return
    for(const r of parts)for(const row of r.rows){
      if(seen.has(row.id))throw Error('历史记录编号重复，请核对')
      seen.add(row.id)
      records.push(row)
    }
  }
  if(valid())state.history=cache={token,batch,scope:me.scope,records,birth:me.past.birth}
}
function care(rows){
  return rows.filter(x=>!x.review&&!x.deleted).map(r=>{
    const base={id:'shared:'+r.id,ts:r.ts}
    if(r.type==='sleep')return {...base,type:'sleep',startTs:r.ts,endTs:r.end,minutes:r.end?Math.round((r.end-r.ts)/60000):0,ongoing:!r.end}
    if(r.type==='feeding')return require('./feeding').record(base.id,r.ts,r.items)
    const drink=require('./drinks').labels[r.type]
    if(drink)return {...base,type:'feed',kind:drink,ml:r.value}
    if(r.type==='food')return {...base,type:'feed',kind:'辅食',food:r.value}
    if(r.type==='diaper')return {...base,type:'diaper',kind:r.value}
    return {...base,type:'feed',kind:r.type==='breast'?'母乳':'奶粉',minutes:r.value,ml:r.value,mlMissing:r.value===null}
  })
}
module.exports={load,care}
