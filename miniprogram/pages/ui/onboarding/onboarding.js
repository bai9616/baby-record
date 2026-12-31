const U = require('../../../utils/ui2026')
// 新用户：首开强制选阶段 -> 基础信息必填 -> 才能进其他页（PF 2026-12-30）
Page({
  data: { stages: U.STAGES, stage: '', nickname: '', role: '', due: '', birth: '', gender: '', feeding: '', modes: U.FEEDING_MODES, err: {} },
  pickStage(e) { this.setData({ stage: e.currentTarget.dataset.k, err: {} }) },
  onInput(e) { this.setData({ [e.currentTarget.dataset.f]: e.detail.value }) },
  pick(e) { this.setData({ [e.currentTarget.dataset.f]: e.currentTarget.dataset.v }) },
  onDate(e) { this.setData({ [e.currentTarget.dataset.f]: e.detail.value }) },
  get needFeeding() { return this.data.stage && this.data.stage !== 'preparing' },
  save() {
    const d = this.data, err = {}
    if (!d.stage) err.stage = '先选一个阶段'
    if (!d.nickname.trim()) err.nickname = '填一下昵称'
    if (!d.role) err.role = '选一下你是谁'
    if (d.stage === 'pregnancy' && !d.due) err.due = '填一下预产期'
    if (['birth', 'infant', 'toddler', 'preschool'].includes(d.stage) && !d.birth) err.birth = '填一下出生日期'
    if (this.needFeeding && !d.feeding) err.feeding = '选一下喂养方式'
    // 性别可选，不校验
    if (Object.keys(err).length) { this.setData({ err }); return }
    Object.assign(U.state.profile, {
      done: true, stage: d.stage, nickname: d.nickname.trim(), role: d.role,
      due: d.due, birth: d.birth, gender: d.gender, feeding: d.feeding || U.state.profile.feeding
    })
    U.state.family.name = d.nickname.trim() + '的家庭'
    wx.switchTab({ url: '/pages/ui/journey/journey' })
  }
})
