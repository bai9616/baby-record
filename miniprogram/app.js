function retryLogout(){
  if(require('./utils/accountMode').enabled)return require('./utils/session').flush()
}
App({onLaunch(){wx.onNetworkStatusChange?.(e=>{if(e.isConnected)retryLogout()})},onShow(){retryLogout();require('./utils/familySync').notify()}})
