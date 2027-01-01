const mode=require('./accountMode')
const auth=require('./session')
function needed(db){
  if(!mode.familyOnly||!auth.token()||auth.invite||auth.associated()||auth.familyVerified())return false
  return require('./route').current(db)<0&&!db.baby?.birth&&!db.due&&!db.records.length
}
function guard(){
  if(!mode.familyOnly||!auth.token()||auth.invite)return false
  try{
    if(!needed(require('./store').load()))return false
    wx.switchTab({url:'/pages/journey/journey'})
  }catch(_){wx.showToast({title:'暂时无法读取档案',icon:'none'})}
  return true
}
// Secondary pages must not inherit the invite exception used by the join flow.
function secondary(){
  if(!mode.familyOnly)return false
  let url='/pages/me/me'
  if(auth.token()){
    if(!auth.invite&&auth.familyVerified())return false
    try{
      const db=require('./store').load()
      if(require('./route').current(db)>=0||db.baby?.birth||db.due||db.records.length)return false
      url='/pages/journey/journey'
    }catch(_){wx.showToast({title:'暂时无法读取档案',icon:'none'})}
  }
  wx.switchTab({url})
  return true
}
module.exports={needed,guard,secondary}
