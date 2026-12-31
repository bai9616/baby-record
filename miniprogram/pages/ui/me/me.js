const U = require('../../../utils/ui2026')
// 我的页：简化卡 + WeUI 列表行；喂养方式与记录页同步
Page({
  data: { family: {}, feeding: '', modes: U.FEEDING_MODES, nickname: '' },
  onShow() {
    if (!U.state.profile.done) { wx.redirectTo({ url: '/pages/ui/onboarding/onboarding' }); return }
    this.setData({ family: U.state.family, feeding: U.state.profile.feeding, nickname: U.state.profile.nickname })
  },
  setFeeding(e) {
    U.state.profile.feeding = e.currentTarget.dataset.v // 记录页 onShow 时同步过滤
    this.setData({ feeding: U.state.profile.feeding })
    wx.showToast({ title: '喂养方式改好了', icon: 'none' })
  },
  tapRow(e) { wx.showToast({ title: e.currentTarget.dataset.t + '（待接业务）', icon: 'none' }) },
  feedback() { wx.setClipboardData({ data: '小陶罐反馈：', success: () => wx.showToast({ title: '复制好了，发给开发者吧', icon: 'none' }) }) }
})
