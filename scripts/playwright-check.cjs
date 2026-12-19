// Playwright 环境自检：缺失依赖明确报未通过，绝不计为通过。
// 用法：node scripts/playwright-check.cjs；退出码 0=可用，1=缺失。
try {
  const { chromium } = require('playwright')
  const exe = process.env.CHROMIUM_PATH || chromium.executablePath()
  const fs = require('node:fs')
  if (!exe || !fs.existsSync(exe)) {
    console.error('playwright 已装但 Chromium 不存在：' + exe + '；运行 npx playwright install chromium 或设置 CHROMIUM_PATH')
    process.exit(1)
  }
  console.log('playwright 可用，Chromium: ' + exe)
} catch (e) {
  console.error('playwright 缺失（' + e.message + '）：布局套件未运行，不计通过。安装：npm i -D playwright && npx playwright install chromium')
  process.exit(1)
}
