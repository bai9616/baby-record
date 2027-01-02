const S=require('./store')
const T=require('./stageTools')
const scope=require('./localScope')
function context(db){
  if(scope.current()&&!scope.owner()&&scope.key(S.KEY)===S.KEY)throw Object.assign(Error('请先确认档案归属'),{unbound:true})
  return JSON.stringify([scope.current(),scope.key(S.KEY),db.stage,db.baby?.id,db.baby?.birth])
}
function loadStageTools(day,db){
  try{
    db=db||S.load()
    const current=context(db)
    const changed=current!==this.stageContext
    this.stageContext=current
    this.setData({stageTools:T.view(db,day||T.dayOf(Date.now())),...(changed?{stageError:'',stageSaved:''}:{})})
  }catch(err){
    this.stageContext=null
    this.setData({stageTools:null,stageError:err.unbound?'':err.message,stageSaved:''})
  }
}
function onStage({detail:e}){
  if(this.stageBusy)return
  this.stageBusy=true
  try{
    const db=S.load()
    if(this.stageContext!==context(db))throw Error('档案已切换，请重新打开')
    if(e.action==='vaccine'){
      return wx.navigateTo({url:'/pages/vaccine/vaccine'})
    }
    if(e.action==='savePump'&&T.dayOf(e.ts)!==this.data.stageTools.day)throw Error('记录日已改变，请切回原日期再保存')
    if(T.change(db,e))S.save(db,true)
    this.loadStageTools(this.data.stageTools.day,db)
    this.setData({stageError:'',stageSaved:e.action==='savePump'?e.id:''})
  }catch(err){
    this.setData({stageError:err.message||'保存失败，请重试',stageSaved:''})
  }finally{this.stageBusy=false}
}
module.exports={onStage,loadStageTools}