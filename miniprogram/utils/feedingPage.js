const F=require('./feeding')
const S=require('./store')

// A component keeps the same id through retries. A new form gets a new id.
function apply(db,id,e) {
  if(e.action==='discardTimer')return F.discardTimer(db,id,e.start)
  if(e.action==='configure'||e.action==='skip') {
    if(e.action==='configure' && !e.mode)throw Error('请选择喂养方式')
    F.configure(db,id,'born',e.action==='skip'?null:e.mode)
  } else if(e.action==='save') {
    const original=e.edit&&db.records?.find(r=>r.id===e.id&&r.type==='feed')
    F.checkItems(F.view(db,id).mode,e.items,original?.items)
    const event={...e,ts:e.ts??Date.now()}
    F.commit(db,id,event)
    return db.records.find(r=>r.id===event.id)
  } else {
    const back=e.action==='start'&&[5,10].includes(e.back)?e.back:0
    F.tick(db,id,e.action,e.side,Date.now()-back*60000)
  }
}
function familySelected(){
  return !!(require('./accountMode').enabled && require('./session').selected())
}
function openFamilyFeeding(){
  getApp().openFamilyFeeding=true
  wx.switchTab({url:'/pages/timeline/timeline'})
}
function handle({detail:e}) {
  if(!e || this.feedingBusy)return
  if(e.action==='cancel')return this.setData({feedingEdit:null,feedingError:''})
  this.feedingBusy=true
  try {
    if(this.data.sharedMode) {
      require('../pages/timeline/shared').feedingChange(this,(box,id)=>{
        if(e.edit){
          const edit=this.data.feedingEdit
          if(e.action!=='save'||!edit||edit.id!==e.id)throw Error('请重新打开家庭详情')
          return {...F.record(e.id,e.ts,e.items),edit:true,version:edit.version}
        }
        const db={records:[],feedingV1:box.feedingV1}
        if(e.action==='save' && (box.recentFeedingIds||[]).includes(e.id))throw Error('该条已加入待传')
        const row=apply(db,id,e)
        box.feedingV1=db.feedingV1
        if(row)box.recentFeedingIds=[...(box.recentFeedingIds||[]),e.id].slice(-100)
        return row
      })
    } else {
      if(familySelected())return openFamilyFeeding()
      const db=S.load()
      if(e.edit && (!this.feedingBase||JSON.stringify(db.records.find(r=>r.id===e.id))!==this.feedingBase))
        throw Error('记录已变化，请重新核对')
      const saved=apply(db,'local',e)
      S.save(db)
      if(this.showRecords){
        this.showRecords()
        if(saved&&!e.edit)this.setData({undo:{kind:'record',id:saved.id,fingerprint:S.stableStringify(saved),label:S.recordTitle(saved)}})
      }
      else this.onShow()
    }
    if(e.action==='save')this.setData({feedingEdit:null})
    this.setData({feedingError:'',feedingSaved:e.action==='save'?e.id:''})
  } catch(err) {
    this.setData({feedingError:err.message||'未确认保存，请核对后重试'})
  } finally {
    this.feedingBusy=false
  }
}
module.exports={handle,apply,familySelected,openFamilyFeeding}