const auth=require('../../utils/session')
const S=require('../../utils/store')
const scope=require('../../utils/localScope')
const L=require('../../utils/sharedLedger')
const ask=(title,content,confirmText)=>new Promise(resolve=>wx.showModal({
  title,content,confirmText,success:r=>resolve(r.confirm),fail:()=>resolve(false)
}))
function plan(db,includePrivate=false){
  const rows=[],counts={care:0,growth:0,photos:0}
  const privateIds=new Set(db.records.filter(x=>x.family===false).map(x=>x.id).filter(Boolean))
  for(const [i,r] of db.records.entries()){
    const source=r.id||'legacy:'+i
    if(!includePrivate && (r.family===false||privateIds.has(r.parentId)))continue
    const row={source,type:r.type,ts:r.ts}
    if(['feed','diaper','sleep'].includes(r.type)){
      if(r.type==='feed'){
        if(r.items)row.items=require('../../utils/feeding').clean(r.items)
        row.kind=r.kind||'奶粉'
        if(['奶粉','水奶','母乳瓶喂','喝水'].includes(row.kind))row.ml=r.mlMissing||!Number(r.ml)?null:Number(r.ml)
        if(row.kind==='母乳')row.minutes=Number(r.minutes)||0
        if(row.kind==='辅食')row.food=r.food||''
      }else if(r.type==='diaper')row.kind=r.kind
      else{
        row.minutes=Number(r.minutes)||0
        if(r.startTs&&r.endTs)Object.assign(row,{ts:r.startTs,endTs:r.endTs})
      }
      counts.care++
    }else{

      if(r.type==='photo'){
        row.path=r.photoPath
        row.story=r.story||''
        row.photoTime=r.photoTime||''
        row.parentId=r.parentId||''
        if(r.photoDate){
          const t=L.start(r.photoDate)
          if(!Number.isFinite(t)||L.day(t)!==r.photoDate)throw Error('照片日期异常，请先核对')
          row.ts=r.photoTime?Date.parse(r.photoDate+'T'+r.photoTime+':00+08:00'):L.day(r.ts)===r.photoDate?r.ts:t
        }
        counts.photos++
      }else if(r.type==='note'){
        row.text=r.text||''
        row.milestone=!!r.milestone
        counts.growth++
      }else if(r.type==='growth'){
        row.height=r.height
        row.weight=r.weight
        counts.growth++
      }else continue
      if(r.type!=='photo'&&r.photoPath){
        rows.push({type:'photo',source:'attached:'+source,ts:r.ts,path:r.photoPath,parentId:source,story:'',photoTime:''})
        counts.photos++
      }
    }
    rows.push(row)
  }
  return {rows,counts,birth:db.baby.birth||''}
}
async function perform(p,remove){
  const f=p.data.family
  if(!p.visible||!f?.owner||p.data.pastBusy||p.data.busy)return
  const state=p.albumState={token:auth.token()}
  const current=()=>p.visible&&p.albumState===state&&state.token===auth.token()&&f.scope===p.data.family?.scope
  function ensure(){if(!current())throw Error('账号或家庭已变更')}
  const send=async(command,args)=>{
    ensure()
    const r=await auth.request(command,{scope:f.scope,confirm:true,...args})
    ensure()
    return r
  }
  p.setData({pastBusy:true,pastProgress:''})
  try{
    if(remove){
      if(!await ask('撤回历史共享','家庭成员将无法再查看本批历史，原手机资料和新共同记录保留。','确认撤回'))return
      let remaining
      do{
        remaining=(await send('pastRemove',{batch:f.past.id})).remaining
        p.setData({pastProgress:'正在清理，剩余 '+remaining+' 批'})
      }while(remaining)
      p.setData({pastProgress:'历史共享已撤回'})
      return
    }
    if(!scope.current()||scope.owner()&&scope.owner()!==scope.current())throw Error('请使用原档案所属账号')
    const db=S.load(),before=S.stateFingerprint(db)
    const priv=db.records.some(r=>['photo','growth','note'].includes(r.type)&&r.family===false)
    const include=priv&&await new Promise(resolve=>wx.showModal({
      title:'原有私密内容',content:'标为仅自己可见的照片和成长日记默认不共享。是否也纳入本次核对？',
      confirmText:'纳入核对',cancelText:'保持私密',success:r=>resolve(r.confirm),fail:()=>resolve(false)
    }))
    const {rows,counts:c,birth}=plan(db,include)
    if(!rows.length)throw Error('没有可共享的历史')
    if(!await ask('确认共享给「'+f.baby+'」',
      '请确认这是本人的原档案。将共享全部历史（含今天已有记录）：照护 '+c.care+' 条、成长 '+c.growth+' 条、照片 '+c.photos+' 张（去定位压缩图）。'+
      (include?'含原私密内容。':'不含标记私密的照片和日记。')+
      '有记录权限的现有及未来成员可查看全部和出生日期，只读成员按日期查看。进行中的睡眠、原图及其他资料保留在原手机。','确认共享'))return
    function unchanged(){
      ensure()
      if(S.stateFingerprint(S.load())!==before)throw Error('资料有变动，请重新核对')
    }
    unchanged()
    const {batch}=await send('pastBegin',{guardian:true,birth,count:rows.length})
    let page=0,part=[],size=0,total=0
    async function flush(){
      if(!part.length)return
      total=(await send('pastAppend',{batch,page:page++,rows:part})).total
      part=[];size=0
      p.setData({pastProgress:'已核对 '+total+' / '+rows.length+'，完成前请留在本页'})
    }
    for(const {path,...item} of rows){
      ensure()
      if(item.type==='photo'){
        if(!path)throw Error('照片文件缺失，未公开本批历史')
        item.image=await require('../journey/album').pixels(p,state,path)
      }
      const length=JSON.stringify(item).length
      if(size+length>145000||part.length>=100)await flush()
      part.push(item);size+=length
    }
    await flush()
    unchanged()
    if(total!==rows.length)throw Error('数量不一致，未公开')
    const done=await send('pastFinish',{batch})
    p.setData({pastProgress:'已共享 '+done.count+' 项，原档案保留'})
  }catch(err){
    if(current())p.setData({pastProgress:err.message+'。请核对共享状态；未完成批次可清理后重试。'})
  }finally{
    if(current()){
      p.albumState=null
      p.setData({pastBusy:false})
      await p.refresh()
    }
  }
}
module.exports={plan,share:p=>perform(p,false),remove:p=>perform(p,true)}
