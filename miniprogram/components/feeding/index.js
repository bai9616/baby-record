// tj-feeding：R-052 喂养 UI 组件（Muse 前端）。
// 只做模板/样式/交互事件，不写存储、不算统计：
// 属性 feeding={status,mode,lastMethod,amounts,timer,lastSide}，
// 事件 triggerEvent('feeding',{action,...})，页面 bind:feeding="onFeeding"。
// action: configure(mode)/skip/start(side)/pause/resume/switch(side)/finish/
//         save({id,ts,items,useTimer,edit?})/cancel。取消不写。
function fields(ts){
  const iso=new Date(ts+28800000).toISOString()
  return {formTs:ts,formDay:iso.slice(0,10),formTime:iso.slice(11,16)}
}
Component({
  properties:{night:Boolean,
    day: String,
    family: Boolean,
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
      const d = { panel: 'edit', formId: edit.id, ...fields(edit.ts), useTimer: false,
        ml: '', leftMin: '', rightMin: '', supplementMl: '' };
      const totals={};
      for(const i of edit.items||[]){
        const v=totals[i.method] = totals[i.method] || {method:i.method,leftMs:0,rightMs:0,ml:0}
        v.leftMs+=i.leftMs||0; v.rightMs+=i.rightMs||0; v.ml+=i.ml||0
      }
      Object.values(totals).forEach(i => {
        if (i.method === 'direct') {
          d.leftMin = String(Math.round((i.leftMs || 0) / 60000));
          d.rightMin = String(Math.round((i.rightMs || 0) / 60000));
        } else if (i.method === 'formula') d.ml = String(i.ml || '');
        else if (i.method === 'bottle') d.supplementMl = String(i.ml || '');
      });
      d.originalFormula=!!totals.formula
      this.setData(d);
    },
    'feeding.mode': function(mode){
      if(mode==='mixed' && this.data.panel==='confirmAdd')this.newForm(this.data.confirmTarget==='formula'?'formula':'direct');
    },
    'saved': function (saved) {
      if (saved && saved === this.data.formId) {
        this.setData({ panel: '', formId: '', ml: '', leftMin: '', rightMin: '', supplementMl: '', useTimer: false });
      }
    },
    'feeding.timer': function (timer) {
      if(!timer && this.data.useTimer)this.setData({panel:'',useTimer:false,correctTime:false,formId:''});
      this.refreshClock();
      if(timer?.phase==='finished' && this.data.panel==='' && this.properties.variant!=='settings' && !this.properties.readonly && this._dismissed!==timer.start)this.resumeSave();
      if(timer && timer.phase !== 'finished' && this.data.panel === 'direct') this.setData({panel:''});
    }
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
    changeTime(e){
      const date=e.currentTarget.dataset.key==='day'?e.detail.value:this.data.formDay
      const time=e.currentTarget.dataset.key==='time'?e.detail.value:this.data.formTime
      const ts=Date.parse(date+'T'+time+':00+08:00')
      if(Number.isFinite(ts))this.setData(fields(ts))
    },
    newForm(panel) {
      const now=fields(Date.now())
      const day=this.properties.day
      const ts=day&&day!==now.formDay?Date.parse(day+'T12:00:00+08:00'):now.formTs
      const f = this.properties.feeding || {};
      const amounts = f.amounts || {};
      this.setData({ panel, formId: 'feed-' + Date.now() + '-' + Math.floor(Math.random() * 1e6),
        ...fields(ts), useTimer: false,
        ml: panel === 'formula' && amounts.formula ? String(amounts.formula) : '',
        supplementMl: panel === 'bottle' && amounts.bottle ? String(amounts.bottle) : '',
        leftMin: '', rightMin: '' });
    },
    // 引导三选一 / 跳过
    chooseMode(e) { if(this.properties.readonly)return; this.setData({panel:''}); this.emit({ action: 'configure', mode: e.currentTarget.dataset.mode }); },
    skipGuide() { this.setData({panel:''}); this.emit({ action: 'skip' }); },
    reopenGuide() { if(this.properties.readonly)return; this.setData({ panel: 'guide' }); },
    // 入口：混合记住上次方式
    openEntry(e) {
      if (this.properties.readonly) return;
      const method = e.currentTarget.dataset.method;
      if(this.properties.feeding?.mode==='formula'&&method!=='formula')return
      if (method === 'direct') this.newForm('direct');
      else this.newForm(method); // bottle | formula
    },
    openLast() {
      const f = this.properties.feeding || {};
      const m = f.mode==='breast' && f.lastMethod==='formula' ? 'direct' : f.lastMethod || 'direct';
      this.openEntry({ currentTarget: { dataset: { method: m } } });
    },
    // 添加奶粉/母乳：先确认，确认才 configure mixed，取消不变
    askAdd(e) { this.setData({ panel: 'confirmAdd', confirmTarget: e.currentTarget.dataset.target }); },
    cancelAdd() { this.setData({ panel: '', confirmTarget: '' }); },
    confirmAdd() {

      this.emit({ action: 'configure', mode: 'mixed' });

    },
    // 计时
    setBack(e){this.setData({back:+e.currentTarget.dataset.minutes})},
    startSide(e) { this.emit({ action: 'start', side: e.currentTarget.dataset.side, back:this.data.back||0 }); this.setData({back:0}); },
    pauseTimer() { this.emit({ action: 'pause' }); },
    resumeTimer() { this.emit({ action: 'resume' }); },
    switchSide() {
      const t = this.properties.feeding.timer;
      this.emit({ action: 'switch', side: t.side === 'L' ? 'R' : 'L' });
    },
    finishTimer() {
      this.emit({ action: 'finish' });
    },
    discardTimer(){
      const timer=this.properties.feeding?.timer
      if(!timer || timer.phase!=='finished' || this.properties.readonly)return
      wx.showModal({title:'放弃本次计时？',content:'本次计时和未保存的补奶将丢弃，已保存的记录不变。',confirmText:'放弃计时',
        success:res=>{
          if(res.confirm && this.properties.feeding?.timer?.start===timer.start && !this.properties.readonly)
            this.emit({action:'discardTimer',start:timer.start})
        }})
    },
    resumeSave() {
      const f = this.properties.feeding || {};
      if(f.timer?.phase!=='finished')return
      const total=f.timer.leftMs+f.timer.rightMs
      this.setData({ panel: 'direct', useTimer: true, correctTime:!total||total>7200000,leftMin:'',rightMin:'',
        formId: 'feed-' + Date.now() + '-' + Math.floor(Math.random() * 1e6),
        formTs: (f.timer && f.timer.start) || Date.now(),
        supplementMl: '', ml: '' });
    },
    cancelPanel() {
      this.setData({back:0})
      if(this.data.useTimer)this._dismissed=this.properties.feeding?.timer?.start;
      this.setData({ panel: '', formId: '', useTimer:false });
      this.emit({ action: 'cancel' });
    },
    onInput(e) { this.setData({ [e.currentTarget.dataset.k]: e.detail.value }); },
    pickMl(e) { this.setData({ ml: String(e.currentTarget.dataset.ml) }); },
    // 保存：同次补奶与亲喂同一 items 数组；失败由页面 feedingError 保留输入重试（formId 不变）
    saveForm() {
      const d = this.data, items = [];
      const num = v => { const n = Number(v); return Number.isFinite(n) && n > 0 ? Math.round(n) : 0; };
      if (d.panel === 'edit') {
        // Preserve unchanged sub-minute durations and repeated supplements when editing another field.
        const left = num(d.leftMin), right = num(d.rightMin);
        const original=(this.properties.edit?.items||[]).filter(i=>i.method==='direct');
        const leftMs=original.reduce((s,i)=>s+i.leftMs,0), rightMs=original.reduce((s,i)=>s+i.rightMs,0);
        const l=left===Math.round(leftMs/60000)?leftMs:left*60000;
        const r=right===Math.round(rightMs/60000)?rightMs:right*60000;
        if(l+r>0)items.push({method:'direct',leftMs:l,rightMs:r});
        if (num(d.supplementMl)) items.push({ method: 'bottle', ml: num(d.supplementMl) });
        if (num(d.ml)) items.push({ method: 'formula', ml: num(d.ml) });
        const previous=this.properties.edit?.items||[];
        const result=[];
        for(const method of ['direct','formula','bottle']){
          const prior=previous.filter(i=>i.method===method);
          const next=items.find(i=>i.method===method);
          if(!next)continue;
          const same=method==='direct' ? l===leftMs && r===rightMs : prior.reduce((a,i)=>a+i.ml,0)===next.ml;
          if(same)result.push(...prior);
          else result.push(next);
        }
        if (!result.length) return;
        this.emit({ action: 'save', id: d.formId, ts: d.formTs, items:result, useTimer: false, edit: true });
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
      const detail={ action: 'save', id: d.formId, ts: d.formTs, items, useTimer: !!d.useTimer }
      if(d.useTimer && d.correctTime){
        const left=Number(d.leftMin),right=Number(d.rightMin)
        if(![left,right].every(n=>Number.isInteger(n)&&n>=0)||left+right<1||left+right>720)
          return wx.showToast({title:'请核对左右分钟数',icon:'none'})
        detail.correction={leftMs:left*60000,rightMs:right*60000}
      }
      this.emit(detail);
    }
  }
});
