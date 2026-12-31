// Run with Playwright and Chromium. Simulates the import row, not a WeChat runtime.
const { chromium } = require('playwright')
const assert = require('node:assert/strict')
const read = file => require('fs').readFileSync(__dirname + '/../miniprogram/' + file, 'utf8')
const xml = read('pages/journey/journey.wxml')
const row = xml.match(/<view [^>]*class="importrow">[\s\S]*?<\/view>/)[0].replace(/<([/]?)view/g, '<$1div')
const hint = xml.match(/class="card welcome".*?\?'[^']*':'([^']+)'/)[1]
const css = read('app.wxss') + read('pages/journey/journey.wxss')
async function test() {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH })
  try {
    const page = await browser.newPage()
    for (const width of [320,375,390,402,414,440]) {
      await page.setViewportSize({width,height:600})
      for (const scale of [1,1.4]) {
        const style = css.replace(/(font-size:\s*)?([\d.]+)rpx/g, (_,font,n) =>
          (font || '') + n * width / 750 * (font ? scale : 1) + 'px')
        await page.setContent(`<style>body{margin:0}page{display:block}
          button:not([size]){width:184px;padding:8px 24px;box-sizing:border-box;border:none}
          ${style}</style><page><div class="page">${row}<div class="card welcome">${hint}</div></div></page>`)
        const valid = await page.evaluate(() => {
          const buttons = [...document.querySelectorAll('button')]
          const parent = document.querySelector('.importrow').getBoundingClientRect()
          const first = buttons[0].getBoundingClientRect()
          return buttons.length === 3 && buttons.concat(document.querySelector('.welcome')).every(el => {
            const r = el.getBoundingClientRect()
            const text = document.createRange()
            text.selectNodeContents(el)
            const t = text.getBoundingClientRect()
            return text.getClientRects().length === 1 && t.left >= r.left && t.right <= r.right &&
              r.left >= parent.left - 1 && r.right <= parent.right + 1 &&
              (el.tagName !== 'BUTTON' || (r.top === first.top && r.height === first.height &&
                Math.abs(r.width - first.width)<1 && Math.abs(r.width - (parent.width - 24*innerWidth/750)/3)<1))
          })
        })
        assert.ok(valid, 'journey layout '+width+'px × '+scale)
      }
    }
    console.log('10 journey layout cases passed')
  } finally { await browser.close() }
}
test().catch(e => {console.error(e);process.exitCode=1})
