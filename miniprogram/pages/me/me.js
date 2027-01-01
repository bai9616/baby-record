const family = require('../../utils/familySync')
const store = require('../../utils/store')
const mode = require('../../utils/accountMode')
Page(mode.enabled ? require('./accountPage') : {
  data: {name:'', baby:'', status:''},
  async onShow() {
    const request = this.request = {}
    let baby = '档案暂不可用'
    try { baby = store.load().baby.name || '完善宝宝档案' } catch (_) {}
    this.setData({baby, name:'', status:'正在确认微信身份…'})
    try {
      const user = await family.call('status')
      if (this.request !== request) return
      const status = !user.role ? '尚未加入家庭' :
        user.role === 'admin' ? '家庭管理员' :
        !user.approved ? '等待管理员确认' : user.write ? '家庭记录者' : '家人 · 只读'
      this.setData({name:user.name || '', status})
    } catch (_) {
      if (this.request === request) this.setData({status:'家庭服务暂不可用，可继续使用本机功能'})
    }
  },
  async onPullDownRefresh(){
    try{await this.onShow()}finally{wx.stopPullDownRefresh?.()}
  },
  onHide() { this.request = null; this.setData({name:'',baby:'',status:''}) },
  onUnload() { this.request = null }
})
