const S = require("../../utils/store.js");
const I = require("../../utils/insights.js");

function addMonths(d, m) { const x = new Date(d); x.setMonth(x.getMonth() + m); return x; }

Page({
  data: { months: [], born: false, series: [], latest: null },
  onShow() {
    const db = S.load();
    const series = I.growthSeries(db.records);
    const maxH = Math.max(1, ...series.map(x => x.height || 0));
    const maxW = Math.max(1, ...series.map(x => x.weight || 0));
    const chart = I.growthChart(db.records);
    this.setData({ chartH: chart.height, chartW: chart.weight });
    this.drawChart(chart);
    this.setData({ series: series.slice().reverse().map(x => Object.assign({}, x, {
      hPct: x.height ? Math.round(x.height / maxH * 100) : 0,
      wPct: x.weight ? Math.round(x.weight / maxW * 100) : 0 })),
      latest: series[series.length - 1] || null });
    if (db.stage !== "born" || !db.baby.birth) {
      this.setData({ born: false, months: [] });
      return;
    }
    const birth = new Date(db.baby.birth + "T00:00:00");
    const now = new Date();
    let total = 0; while (addMonths(birth, total + 1) <= now) total++;
    const months = [];
    for (let m = total; m >= 0; m--) {
      const start = addMonths(birth, m), end = addMonths(birth, m + 1);
      const inMonth = db.records.filter(r => r.ts >= start.getTime() && r.ts < end.getTime());
      const feeds = inMonth.filter(r => r.type === "feed");
      const milk = feeds.reduce((s, r) => s + (+r.ml || 0), 0);
      const sleepMin = inMonth.filter(r => r.type === "sleep").reduce((s, r) => s + (+r.minutes || 0), 0);
      const growths = inMonth.filter(r => r.type === "growth").sort((a, b) => a.ts - b.ts);
      const lastG = growths[growths.length - 1];
      const notes = inMonth.filter(r => r.type === "note" || r.type === "birth")
        .sort((a, b) => a.ts - b.ts)
        .map(r => ({ day: S.fmtDay(r.ts), title: S.recordTitle(r) }));
      const days = Math.max(1, Math.round((Math.min(end, now) - start) / 864e5));
      months.push({
        m,
        title: m === 0 ? "出生第一个月" : "第 " + (m + 1) + " 个月 · " + m + " 月龄",
        range: S.fmtDate(start) + " 起" + (m === total ? " · 进行中" : ""),
        feeds: feeds.length, milk,
        sleepAvg: (sleepMin / 60 / days).toFixed(1),
        diapers: inMonth.filter(r => r.type === "diaper").length,
        growthText: lastG ? S.recordTitle(lastG) : "",
        notes,
        photos: inMonth.filter(r => r.photoPath).map(r => r.photoPath),
        tip: m < 12 ? S.MONTH_TIPS[m] : "",
        open: m === total
      });
    }
    this.setData({ born: true, months });
  },
  // 第十轮7：真正趋势曲线（canvas 折线+点，身高橙/体重红，空值跳过）
  drawChart(chart) {
    if (typeof wx === "undefined" || !wx.createCanvasContext) return;
    const ctx = wx.createCanvasContext("growthChart", this);
    const W = 640, H = 300, pad = 36;
    ctx.setFillStyle("#FFF8EF"); ctx.fillRect(0, 0, W, H);
    ctx.setStrokeStyle("#f3e2d8"); ctx.setLineWidth(1);
    for (let i = 0; i <= 4; i++) { const y = pad + (H - 2 * pad) * i / 4;
      ctx.beginPath(); ctx.moveTo(pad, y); ctx.lineTo(W - pad, y); ctx.stroke(); }
    const line = (pts, color) => { if (!pts.length) return;
      ctx.setStrokeStyle(color); ctx.setLineWidth(4); ctx.beginPath();
      pts.forEach((pt, i) => { const x = pad + pt.x / 100 * (W - 2 * pad), y = pad + pt.y / 100 * (H - 2 * pad);
        i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); });
      ctx.stroke(); ctx.setFillStyle(color);
      pts.forEach(pt => { const x = pad + pt.x / 100 * (W - 2 * pad), y = pad + pt.y / 100 * (H - 2 * pad);
        ctx.beginPath(); ctx.arc(x, y, 7, 0, 6.3); ctx.fill(); }); };
    line(chart.height, "#FF9870"); line(chart.weight, "#A44230");
    ctx.draw();
  },
  toggle(e) {
    const m = e.currentTarget.dataset.m;
    const months = this.data.months.map(x => x.m === m ? Object.assign({}, x, { open: !x.open }) : x);
    this.setData({ months });
  },
  goGrowth() { wx.navigateTo({ url: "/pages/record/record?type=growth" }); },
  editGrowth(e) { wx.navigateTo({ url: "/pages/record/record?type=growth&id=" + encodeURIComponent(e.currentTarget.dataset.id) }); }
});
