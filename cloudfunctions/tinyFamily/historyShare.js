// Separate immutable snapshot. Never publish a partially uploaded batch.
const {check,id}=require('./sharedRows')
const key=(g,n)=>'past:'+g.id+':'+n
const stamp=t=>new Date(t+28800000).toISOString().slice(0,10)
function clean(row,now){
  const {source,type,ts}=row
  check(typeof source==='string'&&source.length>0&&source.length<=128)
  check(Number.isSafeInteger(ts)&&ts>0&&ts<=now,'历史日期无效')
  const item={source,type,ts}
  if(type==='feed' && row.items!==undefined){
    const {items}=require('./sharedRows').clean({type:'feeding',ts,items:row.items},0,now)
    item.items=items
    item.kind=items.length>1?'混合喂养':{direct:'母乳',formula:'奶粉',bottle:'母乳瓶喂'}[items[0].method]
    item.ml=items.reduce((sum,i)=>sum+(i.ml||0),0)||null
    item.minutes=items.reduce((sum,i)=>sum+(i.leftMs||0)+(i.rightMs||0),0)/60000
  }else if(type==='feed'){
    check(['奶粉','母乳','辅食','水奶','母乳瓶喂','喝水'].includes(row.kind))
    item.kind=row.kind
    if(['奶粉','水奶','母乳瓶喂','喝水'].includes(row.kind)){
      check(row.kind==='奶粉'&&row.ml===null||Number.isInteger(row.ml)&&row.ml>0&&row.ml<=2000)
      item.ml=row.ml
      item.mlMissing=row.ml===null
    }else if(row.kind==='母乳')item.minutes=duration(row.minutes)
    else item.food=text(row.food,120)
  }else if(type==='diaper'){
    check(['尿','便','尿+便','尿湿','便便','混合'].includes(row.kind))
    item.kind=row.kind
  }else if(type==='sleep'){
    item.minutes=duration(row.minutes)
    if(row.endTs){
      check(Number.isSafeInteger(row.endTs)&&row.endTs>ts&&row.endTs<=now)
      item.startTs=ts
      item.endTs=row.endTs
    }
  }else if(type==='photo'){
    check(typeof row.image==='string'&&row.image.length<=96000&&/^data:image\/jpeg;base64,\/9j\/[A-Za-z0-9+/]+=*$/.test(row.image),'照片编码无效')
    item.image=row.image
    item.photoDate=stamp(ts)
    item.photoTime=text(row.photoTime,5)
    item.story=text(row.story,1000)
    if(row.parentId)item.parentId=text(row.parentId,128)
  }else if(type==='growth'){
    for(const k of ['height','weight'])if(row[k]!=null&&row[k]!==''){
      check(Number.isFinite(+row[k])&&+row[k]>0)
      item[k]=+row[k]
    }
  }else{
    check(type==='note')
    item.text=text(row.text,5000)
    item.milestone=!!row.milestone
  }
  return item
}
function text(v,max){
  check(typeof v==='string'&&v.length<=max,'历史内容过长，请核对')
  return v
}
function duration(v){
  check(Number.isFinite(v)&&v>=0&&v<=10080,'时长无效')
  return v
}
async function history(tx,g,m,e,now){
  const h=g.past,cmd=e.command
  const save=async result=>{
    await tx.set('house:'+g.id,g)
    return result
  }
  if(cmd==='pastRead'||cmd==='pastPhoto'){
    check(h?.live&&h.id===e.batch&&!g.stopped&&g.baby,'历史共享已变化，请刷新')
    check(Number.isInteger(e.page)&&e.page>=0&&e.page<h.pages)
    const page=await tx.get(key(g,e.page))
    check(page?.batch===h.id,'历史分卷读取失败')
    const end=m.role==='viewer'?m.range?.until:null
    const visible=r=>m.role!=='viewer'||(r.ts>=(m.range?.from??m.from)&&(!end||r.ts<end))
    if(cmd==='pastPhoto'){
      const r=page.rows[e.index]
      check(r?.type==='photo'&&visible(r))
      return {image:r.image}
    }
    const rows=[]
    page.rows.forEach((row,i)=>{
      if(!visible(row))return
      const {image,source,parentId,...r}=row
      r.id='past:'+source
      if(m.id===h.author)r.source=source
      if(parentId)r.parentId='past:'+parentId
      if(image)r.photoPath='archive:'+h.id+':'+e.page+':'+i
      if(end&&r.endTs>end){r.endTs=end;r.minutes=Math.round((end-r.ts)/60000)}
      rows.push(r)
    })
    return {rows}
  }
  check(m.role==='owner'&&e.confirm===true,'仅家庭所有者可确认历史共享')
  if(cmd==='pastBegin'){
    check(!h&&!g.stopped&&g.baby&&e.guardian===true,'已有共享或待处理批次，请先核对')
    check(Number.isInteger(e.count)&&e.count>0&&e.count<=30000)
    check(!e.birth||/^\d{4}-\d{2}-\d{2}$/.test(e.birth)&&stamp(Date.parse(e.birth+'T00:00:00+08:00'))===e.birth&&e.birth<=stamp(now))
    g.past={id:id(),author:m.id,count:e.count,birth:e.birth||'',pages:0,total:0,at:now,live:false}
    return save({batch:g.past.id})
  }
  check(h&&e.batch===h.id,'批次已变化，请刷新')
  if(cmd==='pastRemove'){
    h.live=false
    h.removing=true
    if(h.pages)await tx.remove(key(g,--h.pages))
    if(!h.pages)delete g.past
    return save({remaining:h.pages})
  }
  check(!g.stopped&&h.author===m.id&&!h.removing&&!h.live)
  if(cmd==='pastAppend'){
    check(e.page===h.pages&&h.pages<512&&Array.isArray(e.rows)&&e.rows.length>0&&e.rows.length<=100,'分卷顺序或容量异常')
    const rows=e.rows.map(r=>clean(r,now))
    check(Buffer.byteLength(JSON.stringify(rows))<480000&&h.total+rows.length<=h.count,'分卷太大，请重新核对')
    await tx.set(key(g,h.pages++),{batch:h.id,rows})
    h.total+=rows.length
    return save({total:h.total})
  }
  check(cmd==='pastFinish'&&h.total===h.count,'历史尚未全部上传')
  h.live=true
  return save({count:h.total})
}
module.exports=history
module.exports.clean=clean
