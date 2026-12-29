// tj-stage-tools：R-052 第三批 P1 UI（Muse 前端）。
// 吸奶独立入口（仅个人可见、不计宝宝喂养、不做库存）+ 分省疫苗入口管理。
// 属性 tools={day,entries:[{id,label,enabled}],pump:{...rows},vaccine:{configured,region,mode}}
// 事件 triggerEvent('stage',detail)：savePump/entries/vaccine。只发事件，不写存储。
Component({
  properties: {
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
      const now = new Date();
      const pad = n => String(n).padStart(2, '0');
      this.setData({ panel: 'pump',
        formId: 'pump-' + Date.now() + '-' + Math.floor(Math.random() * 1e6),
        time: pad(now.getHours()) + ':' + pad(now.getMinutes()),
        leftMl: '', rightMl: '', minutes: '' });
    },
    cancelPump() { this.setData({ panel: '', formId: '' }); },
    onInput(e) { this.setData({ [e.currentTarget.dataset.k]: e.detail.value }); },
    onTime(e) { this.setData({ time: e.detail.value }); },
    savePump() {
      const num = v => { const n = Number(v); return Number.isFinite(n) && n >= 0 ? Math.round(n) : 0; };
      const leftMl = num(this.data.leftMl), rightMl = num(this.data.rightMl);
      if (leftMl + rightMl <= 0) return;
      const day = (this.properties.tools || {}).day;
      let ts = Date.now();
      if (day && this.data.time) {
        const t = new Date(day + 'T' + this.data.time + ':00').getTime();
        if (Number.isFinite(t)) ts = Math.min(t, Date.now());
      }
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
