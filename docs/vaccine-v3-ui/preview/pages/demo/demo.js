// 临时预览页：全部虚构数据。模拟保存明确标注，不写入。
// 使用前把仓库 miniprogram/components/vaccine-ui 复制到本目录 components/ 下，再用微信开发者工具打开 preview/。
Page({
  data: {
    view: 'home',
    home: {
      regionLabel: '接种地 · 陕西省 › 西安市', planState: 'active',
      next: { id: 'plan-demo-1', dateLabel: '6月11日', title: '五联、口服轮状（虚构）', statusLabel: '已过计划日 · 待核对', statusTone: 'warn', kindLabel: '自己计划' },
      countsLabel: '已登记 5 剂 · 待安排 2 项 · 待核对 2 项',
      monthLabel: '2026年6月', weekdays: ['一','二','三','四','五','六','日'],
      cells: [], dayTitle: '2026-06-11 当日',
      dayItems: [
        { id: 'plan-demo-1', title: '五联（虚构）', sub: '个人计划 6月9日 · 门诊已约 6月10日', statusLabel: '已过计划日 · 待核对', statusTone: 'warn', kindLabel: '自己计划' },
        { id: 'plan-demo-2', title: '口服轮状（虚构）', sub: '同日第二项', statusLabel: '已过计划日 · 待核对', statusTone: 'warn', kindLabel: '自己计划' }
      ]
    },
    register: {
      title: '记录接种', modeLabel: '刚在门诊接种', sharedLabel: '同次共用日期与门诊',
      hint: '单剂沿用现有快捷路径；多品种按需点“再加一种”。',
      dateLabel: '2026-06-11', place: '虚构社区卫生服务中心', saveState: 'idle', canAddMore: false,
      demoNote: '模拟保存不会写入。',
      items: [
        { id: 'evt-demo-1', name: '五联（虚构）', doseLabel: '第1剂', routeLabel: '注射', statusLabel: '待保存', statusTone: 'warn', expanded: false, removable: true },
        { id: 'evt-demo-2', name: '五价口服轮状（虚构）', doseLabel: '第1剂', routeLabel: '口服', statusLabel: '待保存', statusTone: 'warn', expanded: false, removable: true }
      ]
    },
    aftercare: {
      context: 'onsite', visitLabel: '虚构到诊：2026-06-11 · 五联 + 口服轮状同次登记', canRecordSymptom: true,
      alerts: [], common: [
        { title: '在门诊', text: '接种后在现场留观至少30分钟，有任何不适立即告诉医护人员。无异常再离开。' },
        { title: '立即呼救', text: '呼吸困难、口唇发紫、面部或喉咙突然肿胀、抽搐、突然瘫软或叫不醒，或发热伴按压不褪色的皮疹，立即呼救。还在门诊就喊医护人员，离开后立即拨打120。' }
      ],
      products: [
        { id: 'evt-demo-1', name: '五联（虚构）', doseLabel: '第1剂', windowLabel: '前1至2天', reactions: ['针口疼痛、红肿，可能发热、哭闹增多、吃得少。'], careText: '持续哭闹哄不好或整条肢体明显肿胀时马上就医。轻微针口不适可用干净凉湿毛巾轻敷。', sourceLabel: 'R05、R15、R16、R07' },
        { id: 'evt-demo-2', name: '口服轮状病毒疫苗（虚构）', doseLabel: '第1剂', windowLabel: '任何时候都要留意，尤其是第1、2剂后的一周', reactions: ['可能短暂烦躁、轻微腹泻或呕吐。注意吃奶、精神和尿量。'], careText: '若一阵阵剧烈哭闹、蜷腿像肚子痛，或反复呕吐、便血、突然虚弱，立即去儿科急诊排查肠套叠。不要等到便血，也不要等下次提醒。任何剂次后都要留意。留意吃奶、呕吐和尿量。就诊时告诉医生口服轮状疫苗的日期。', sourceLabel: 'R05、R17、R18、R04' }
      ],
      sources: [{ id: 'R05', title: '美国 CDC｜按疫苗列出的可能反应', meta: '资料日期与范围见 V3 清单第 7 章' }]
    },
    state: { title: '已记下这次接种（模拟）', text: '状态：保存成功（模拟，未写入）。', statusLabel: '保存成功（模拟）', tone: 'ok', actionLabel: '查看接种后观察', secondaryLabel: '历史回看' }
  },
  onLoad: function () {
    var cells = [];
    for (var i = 0; i < 3; i++) cells.push({ key: 'b' + i });
    for (var d = 1; d <= 30; d++) {
      var date = '2026-06-' + (d < 10 ? '0' : '') + d;
      cells.push({ key: date, id: date, day: d, selected: d === 11, marks: d === 11 ? [{ label: '!待核对', tone: 'warn' }] : d === 18 ? [{ label: '✓已接种', tone: 'ok' }] : [] });
    }
    this.setData({ 'home.cells': cells });
  },
  go: function (e) { this.setData({ view: e.currentTarget.dataset.view }); },
  onEvent: function (e) {
    // 预览只切换视图演示意图，不保存、不判断剂次/日期/权限。
    var type = e.type;
    if (type === 'taprecord' || type === 'tapitem') this.setData({ view: 'register' });
    else if (type === 'tapsave' || type === 'tapretry') this.setData({ view: 'success' });
    else if (type === 'tapaction') this.setData({ view: 'aftercare' });
    else if (type === 'tapsecondary') this.setData({ view: 'home' });
    else if (type === 'tapclose') this.setData({ view: 'home' });
  }
});
