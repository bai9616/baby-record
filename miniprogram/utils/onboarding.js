const mode=require('./accountMode')
const auth=require('./session')
function needed(db){
  if(!mode.familyOnly||!auth.token()||auth.invite)return false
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
module.exports={needed,guard}
