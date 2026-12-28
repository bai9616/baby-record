// 仅展示与派发事件：不判断剂次、不生成日期、不推断权限、不读写存储。
Component({
  properties: {
    model: { type: Object, value: {} },
    theme: { type: String, value: 'light' },
    largeFont: { type: Boolean, value: false }
  },
  data: { showConfirm: false },
  methods: {
    fire: function (e) {
      var d = e.currentTarget.dataset || {};
      this.triggerEvent(d.event || 'tapaction', { intent: d.intent || d.event || '', id: d.id || '', groupId: d.group || '' });
    },
    onField: function (e) {
      var d = e.currentTarget.dataset || {};
      this.triggerEvent('fieldchange', { intent: 'field', id: d.id || '', field: d.field || '', value: e.detail.value });
    },
    openConfirm: function () { this.setData({ showConfirm: true }); },
    closeConfirm: function () { this.setData({ showConfirm: false }); this.triggerEvent('tapcancelconfirm', { intent: 'cancel-confirm', id: '' }); },
    confirm: function (e) { this.setData({ showConfirm: false }); this.fire(e); }
  }
});
