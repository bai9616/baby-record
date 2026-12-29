// 真实运行截图复现脚本（Issue #4 复审整改）
// 用法: npm i playwright-core 后 node docs/vaccine-v3-ui/qa/shots.cjs [输出目录]
// 浏览器: 环境变量 CHROME_PATH 指定 Chromium；本机为 /opt/hatch/bin/hatch-chromium-sandbox
// 数据全部虚构；截图为浏览器真实渲染 demo.html，非微信真机；模拟保存未接入，不算真实保存。
const { chromium } = require('playwright-core');
const path = require('path');
const fs = require('fs');
const OUT = process.argv[2] || path.join(__dirname, '..', 'screenshots');
const DEMO = 'file://' + path.join(__dirname, '..', 'demo.html');
fs.mkdirSync(OUT, { recursive: true });
(async () => {
  const browser = await chromium.launch({
    executablePath: process.env.CHROME_PATH || '/opt/hatch/bin/hatch-chromium-sandbox',
    args: ['--no-sandbox'],
  });
  const shots = [];
  async function shot(name, url, opts = {}) {
    const w = opts.width || 390;
    const page = await browser.newPage({ viewport: { width: Math.max(w + 40, 480), height: opts.height || 900 } });
    await page.goto(url);
    await page.waitForTimeout(250);
    if (opts.act) await opts.act(page);
    await page.waitForTimeout(200);
    const el = await page.$('#phone');
    await el.screenshot({ path: path.join(OUT, name + '.png') });
    shots.push(name);
    await page.close();
  }
  const q = (s) => DEMO + '?' + s;
  // 宽度矩阵：首页/月历（含月历标题不折行验证）
  await shot('matrix-home-320', q('view=home&w=320'), { width: 320 });
  await shot('matrix-home-390', q('view=home&w=390'));
  await shot('matrix-home-440', q('view=home&w=440'), { width: 440 });
  // 放大字体
  await shot('matrix-home-large-390', q('view=home&w=390&large=1'));
  await shot('matrix-register-large-320', q('view=register&w=320&large=1'), { width: 320 });
  // 单剂快捷：登记页移除到一项
  await shot('matrix-register-single-390', q('view=register&w=390'), {
    act: async (p) => { await p.click('text=仅登记一项'); },
  });
  // 同次两种
  await shot('matrix-register-two-390', q('view=register&w=390'));
  await shot('matrix-register-two-320', q('view=register&w=320'), { width: 320 });
  // 保存失败保留内容：先改输入再模拟失败
  await shot('matrix-save-failed-390', q('view=register&w=390'), {
    act: async (p) => {
      const inputs = await p.$$('input.field');
      await inputs[0].fill('虚构社区卫生服务中心（已改）');
      await p.click('text=模拟保存失败');
    },
  });
  // 历史回看
  await shot('matrix-history-390', q('view=aftercare&ctx=history&w=390'));
  await shot('matrix-detail-390', q('view=detail&w=390'));
  // 只读家庭（详情页家庭视图卡片滚入视野）
  await shot('matrix-family-readonly-390', q('view=detail&w=390'), {
    act: async (p) => { await p.evaluate(() => window.scrollTo(0, document.body.scrollHeight)); },
  });
  // 无登录入口（公共求助）
  await shot('matrix-public-nologin-390', q('view=aftercare&ctx=public&w=390'));
  // 键盘遮挡模拟：聚焦底部输入框，注入模拟键盘高度占位后截图（真机键盘仍待验）
  await shot('matrix-keyboard-sim-390', q('view=register&w=390'), {
    act: async (p) => {
      await p.click('text=展开批号、费用和备注（可选）');
      const fields = await p.$$('input.field');
      await fields[fields.length - 1].focus();
      await p.evaluate(() => {
        const kb = document.createElement('div');
        kb.textContent = '模拟键盘占位（约 260px）— 真机键盘遮挡待验';
        kb.style.cssText = 'position:fixed;left:0;right:0;bottom:0;height:260px;background:#d8d8de;color:#333;display:flex;align-items:center;justify-content:center;font-size:14px;z-index:99';
        document.body.appendChild(kb);
        document.activeElement.scrollIntoView({ block: 'center' });
      });
    },
  });
  // 底部安全区：注入 34px 安全区内边距示意（env() 在桌面浏览器为 0，真机待验）
  await shot('matrix-safe-area-sim-390', q('view=home&w=390'), {
    act: async (p) => {
      await p.evaluate(() => {
        const s = document.getElementById('screen');
        s.style.paddingBottom = '52px';
        const bar = document.createElement('div');
        bar.textContent = '底部安全区示意 34px（真机 env(safe-area-inset-bottom) 待验）';
        bar.style.cssText = 'background:#ffe7dc;color:#a44230;text-align:center;font-size:12px;padding:6px';
        document.getElementById('phone').appendChild(bar);
        window.scrollTo(0, document.body.scrollHeight);
      });
    },
  });
  console.log('shots:', shots.join(', '));
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
