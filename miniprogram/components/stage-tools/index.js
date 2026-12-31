// tj-stage-tools：R-052 第三批 P1 UI（Muse 前端）。
// 吸奶独立入口（仅个人可见、不计宝宝喂养、不做库存）+ 分省疫苗入口管理。
// 属性 tools={day,entries:[{id,label,enabled}],pump:{...rows},vaccine:{configured,region,mode}}
// 事件 triggerEvent('stage',detail)：savePump/entries/vaccine。只发事件，不写存储。
Component({
  properties:{night:Boolean,formula:Boolean,
    tools: { type: Object, value: null },
    error: { type: String, value: '' },
    saved: { type: String, value: '' },
    variant: { type: String, value: 'record' } // record 记录页 / settings 设置页
  },
  data: {
    panel: '', // '' | pump
    leftMl: '', rightMl: '', minutes: '', time: '',
    formId: ''
  },
  observers: {
    'tools': function(tools){
      if(!tools && this.data.formId)this.cancelPump()
    },
    'saved': function (saved) {
      if (saved && saved === this.data.formId) {
        this.setData({ panel: '', formId: '', leftMl: '', rightMl: '', minutes: '' });
      }
    }
  },
  methods: {
    emit(detail) { this.triggerEvent('stage', detail); },
    entryEnabled(id) {
      const e = ((this.properties.tools || {}).entries || []).find(x => x.id === id);
      return !e || e.enabled !== false;
    },
    openPump() {
      if(this.properties.formula)return
      if(this.data.formId||!this.properties.tools)return
      this.setData({ panel: 'pump', formDay:this.properties.tools.day,
        formId: 'pump-' + Date.now() + '-' + Math.floor(Math.random() * 1e6),
        time:new Date(Date.now()+28800000).toISOString().slice(11,16),
        leftMl: '', rightMl: '', minutes: '' }, () => {
        const query = this.createSelectorQuery()
        query.select('.pump-form').boundingClientRect()
        query.selectViewport().scrollOffset()
        query.exec(([box, viewport]) => {
          if (!box || !viewport || this.data.panel !== 'pump') return
          if (box.bottom > wx.getWindowInfo().windowHeight || box.top < 0) {
            wx.pageScrollTo({scrollTop:Math.max(0,viewport.scrollTop+box.top-12),duration:180})
          }
        })
      });
    },
    cancelPump() { this.setData({ panel: '', formId: '' }); },
    onInput(e) { this.setData({ [e.currentTarget.dataset.k]: e.detail.value }); },
    onTime(e) { this.setData({ time: e.detail.value }); },
    savePump() {
      if(!this.data.formId)return
      const num=v=>/^\d+$/.test(String(v))?Number(v):v===''?0:NaN
      const leftMl=num(this.data.leftMl),rightMl=num(this.data.rightMl)
      const ts=Date.parse(this.data.formDay+'T'+this.data.time+':00+08:00')
      // 失败保留输入与同一 formId 重试；saved 返回 id 后关表单
      this.emit({ action: 'savePump', id: this.data.formId, ts,
        leftMl, rightMl, minutes: num(this.data.minutes) });
    },
    openVaccine() { this.emit({ action: 'vaccine' }); },
    // 入口管理：启用/关闭与上下排序，按传入顺序回传 entries
    toggleEntry(e) {
      const id = e.currentTarget.dataset.id;
      const entries = ((this.properties.tools || {}).entries || [])
        .map(x => ({ id: x.id, enabled: x.id === id ? x.enabled === false : x.enabled !== false }));
      this.emit({ action: 'entries', entries });
    },
    moveEntry(e) {
      const { id, dir } = e.currentTarget.dataset;
      const list = ((this.properties.tools || {}).entries || [])
        .map(x => ({ id: x.id, enabled: x.enabled !== false }));
      const i = list.findIndex(x => x.id === id);
      const j = i + Number(dir);
      if (i < 0 || j < 0 || j >= list.length) return;
      [list[i], list[j]] = [list[j], list[i]];
      this.emit({ action: 'entries', entries: list });
    }
  }
});
