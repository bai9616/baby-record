// tj-feeding：R-052 喂养 UI 组件（Muse 前端）。
// 只做模板/样式/交互事件，不写存储、不算统计：
// 属性 feeding={status,mode,lastMethod,amounts,timer,lastSide}，
// 事件 triggerEvent('feeding',{action,...})，页面 bind:feeding="onFeeding"。
// action: configure(mode)/skip/start(side)/pause/resume/switch(side)/finish/
//         save({id,ts,items,useTimer,edit?})/cancel。取消不写。
Component({
  properties: {
    feeding: { type: Object, value: null },
    error: { type: String, value: '' },
    saved: { type: String, value: '' },
    edit: { type: Object, value: null },
    readonly: { type: Boolean, value: false },
    variant: { type: String, value: 'full' } // full 记录页 / entry 首页 / settings 档案
  },
  data: {
    panel: '', // '' | guide | direct | bottle | formula | manual | confirmAdd | edit
    confirmTarget: '', // formula | breast
    ml: '', leftMin: '', rightMin: '', supplementMl: '',
    formId: '', formTs: 0, useTimer: false,
    clock: '', leftText: '0 分钟', rightText: '0 分钟'
  },
  observers: {
    'edit': function (edit) {
      if (!edit) { if (this.data.panel === 'edit') this.setData({ panel: '' }); return; }
      const d = { panel: 'edit', formId: edit.id, formTs: edit.ts, useTimer: false,
        ml: '', leftMin: '', rightMin: '', supplementMl: '' };
      (edit.items || []).forEach(i => {
        if (i.method === 'direct') {
          d.leftMin = String(Math.round((i.leftMs || 0) / 60000));
          d.rightMin = String(Math.round((i.rightMs || 0) / 60000));
        } else if (i.method === 'formula') d.ml = String(i.ml || '');
        else if (i.method === 'bottle') d.supplementMl = String(i.ml || '');
      });
      this.setData(d);
    },
    'saved': function (saved) {
      if (saved && saved === this.data.formId) {
        this.setData({ panel: '', formId: '', ml: '', leftMin: '', rightMin: '', supplementMl: '', useTimer: false });
      }
    },
    'feeding.timer': function () { this.refreshClock(); }
  },
  lifetimes: {
    attached() {
      this._tick = setInterval(() => this.refreshClock(), 1000);
      this.refreshClock();
    },
    detached() { if (this._tick) clearInterval(this._tick); }
  },
  methods: {
    emit(detail) { this.triggerEvent('feeding', detail); },
    fmt(ms) {
      const s = Math.max(0, Math.floor(ms / 1000));
      const m = Math.floor(s / 60);
      return m + ' 分 ' + String(s % 60).padStart(2, '0') + ' 秒';
    },
    refreshClock() {
      const t = this.properties.feeding && this.properties.feeding.timer;
      if (!t) return;
      let left = t.leftMs || 0, right = t.rightMs || 0;
      if (t.phase === 'running') {
        const extra = Math.max(0, Date.now() - t.at);
        if (t.side === 'L') left += extra; else right += extra;
      }
      this.setData({ clock: this.fmt(left + right),
        leftText: this.fmt(left), rightText: this.fmt(right) });
    },
    newForm(panel) {
      const f = this.properties.feeding || {};
      const amounts = f.amounts || {};
      this.setData({ panel, formId: 'feed-' + Date.now() + '-' + Math.floor(Math.random() * 1e6),
        formTs: Date.now(), useTimer: false,
        ml: amounts.formula ? String(amounts.formula) : '',
        supplementMl: amounts.bottle ? String(amounts.bottle) : '',
        leftMin: '', rightMin: '' });
    },
    // 引导三选一 / 跳过
    chooseMode(e) { this.emit({ action: 'configure', mode: e.currentTarget.dataset.mode }); },
    skipGuide() { this.emit({ action: 'skip' }); },
    reopenGuide() { this.setData({ panel: 'guide' }); },
    // 入口：混合记住上次方式
    openEntry(e) {
      if (this.properties.readonly) return;
      const method = e.currentTarget.dataset.method;
      if (method === 'direct') this.newForm('direct');
      else this.newForm(method); // bottle | formula
    },
    openLast() {
      const f = this.properties.feeding || {};
      const m = f.lastMethod || (f.mode === 'breast' ? 'direct' : 'formula');
      this.openEntry({ currentTarget: { dataset: { method: m } } });
    },
    // 添加奶粉/母乳：先确认，确认才 configure mixed，取消不变
    askAdd(e) { this.setData({ panel: 'confirmAdd', confirmTarget: e.currentTarget.dataset.target }); },
    cancelAdd() { this.setData({ panel: '', confirmTarget: '' }); },
    confirmAdd() {
      const target = this.data.confirmTarget;
      this.emit({ action: 'configure', mode: 'mixed' });
      this.newForm(target === 'formula' ? 'formula' : 'direct');
    },
    // 计时
    startSide(e) { this.emit({ action: 'start', side: e.currentTarget.dataset.side }); },
    pauseTimer() { this.emit({ action: 'pause' }); },
    resumeTimer() { this.emit({ action: 'resume' }); },
    switchSide() {
      const t = this.properties.feeding.timer;
      this.emit({ action: 'switch', side: t.side === 'L' ? 'R' : 'L' });
    },
    finishTimer() {
      this.emit({ action: 'finish' });
      const f = this.properties.feeding || {};
      this.setData({ panel: 'direct', useTimer: true,
        formId: 'feed-' + Date.now() + '-' + Math.floor(Math.random() * 1e6),
        formTs: (f.timer && f.timer.start) || Date.now(),
        supplementMl: '', ml: f.amounts && f.amounts.formula ? String(f.amounts.formula) : '' });
    },
    cancelPanel() {
      this.setData({ panel: '', formId: '' });
      this.emit({ action: 'cancel' });
    },
    onInput(e) { this.setData({ [e.currentTarget.dataset.k]: e.detail.value }); },
    pickMl(e) { this.setData({ ml: String(e.currentTarget.dataset.ml) }); },
    // 保存：同次补奶与亲喂同一 items 数组；失败由页面 feedingError 保留输入重试（formId 不变）
    saveForm() {
      const d = this.data, items = [];
      const num = v => { const n = Number(v); return Number.isFinite(n) && n > 0 ? Math.round(n) : 0; };
      if (d.panel === 'edit') {
        const left = num(d.leftMin), right = num(d.rightMin);
        if (left + right > 0) items.push({ method: 'direct', leftMs: left * 60000, rightMs: right * 60000 });
        if (num(d.supplementMl)) items.push({ method: 'bottle', ml: num(d.supplementMl) });
        if (num(d.ml)) items.push({ method: 'formula', ml: num(d.ml) });
        if (!items.length) return;
        this.emit({ action: 'save', id: d.formId, ts: d.formTs, items, useTimer: false, edit: true });
        return;
      }
      if (d.panel === 'direct') {
        if (!d.useTimer) {
          const left = num(d.leftMin), right = num(d.rightMin);
          if (left + right <= 0) return;
          items.push({ method: 'direct', leftMs: left * 60000, rightMs: right * 60000 });
        }
        if (num(d.ml)) items.push({ method: 'formula', ml: num(d.ml) });
        if (num(d.supplementMl)) items.push({ method: 'bottle', ml: num(d.supplementMl) });
      } else if (d.panel === 'bottle') {
        if (!num(d.supplementMl)) return;
        items.push({ method: 'bottle', ml: num(d.supplementMl) });
      } else if (d.panel === 'formula') {
        if (!num(d.ml)) return;
        items.push({ method: 'formula', ml: num(d.ml) });
      } else return;
      this.emit({ action: 'save', id: d.formId, ts: d.formTs, items, useTimer: !!d.useTimer });
    }
  }
});
