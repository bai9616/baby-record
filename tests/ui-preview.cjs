// Run locally with Playwright. All inputs live in a fresh offline browser context.
const { chromium } = require('playwright')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const { pathToFileURL } = require('node:url')
require('../scripts/ui-preview.cjs')
const root = path.join(__dirname, '..')
const out = path.join(root, '.ui-output')
const url = file => pathToFileURL(path.join(root, file)).href
const args = process.argv.slice(2)
const filters = args.filter(x => !x.startsWith('--'))
const shots = !args.includes('--check')
const matrix = args.includes('--all') ? ['', '?night=1', '?device=17', '?device=17&night=1'] : ['']
const main = ['time','record','mine','home','growth','vaccine','settings','recordEdit',
  'moments','care','family','history','vault','backup']
const escape = s => s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
async function run() {
  const browser = await chromium.launch({executablePath: process.env.CHROMIUM_PATH || undefined})
  try {
    const page = await browser.newPage({viewport:{width:1120,height:1430}, offline:true, reducedMotion:'reduce'})
    const errors = []
    page.setDefaultTimeout(4000)
    page.on('pageerror', err => errors.push(err.message))
    page.on('requestfailed', req => errors.push(req.url()))
    await page.goto(url('preview/index.html'))
    const list = await page.locator('#pageDir option').evaluateAll(options =>
      options.map(o => ({id:o.value, name:o.textContent.trim()})))
    const ids = list.map(x => x.id)
    assert.equal(new Set(ids).size, ids.length, '目录重复')
    assert.deepEqual(ids.filter(id => !id.startsWith('sheet:')), main)
    for (const id of main) assert.ok(fs.existsSync(path.join(root, 'preview/pages', id+'.js')), id)
    for (const id of filters) assert.ok(ids.includes(id), '找不到 '+id)
    const cases = list.filter(x => !filters.length || filters.includes(x.id))
    const cards = []
    let count = 0
    for (const suffix of matrix) {
      for (const {id, name} of cases) {
        const hash = '#' + id + suffix
        // A new document per shot prevents one screen's state leaking into another.
        await page.goto('about:blank')
        await page.goto(url('.ui-output/preview.html') + hash)
        assert.deepEqual(errors, [], hash + ' ' + errors.join(', '))
        assert.equal(new URL(page.url()).hash, hash)
        assert.equal(await page.inputValue('#pageDir'), id)
        const sheet = id.startsWith('sheet:')
        assert.equal(await page.locator('#sheetBox').isVisible(), sheet, hash)
        assert.ok((await page.innerText(sheet ? '.sheet-title' : '#screen')).trim(), hash)
        assert.equal(await page.locator('[data-goto="audit"],option[value="audit"]').count(), 0)
        assert.equal(await page.locator('#phone.night').count(), Number(suffix.includes('night')))
        assert.equal(await page.locator('#phone').evaluate(el=>el.clientWidth), suffix.includes('17') ? 402 : 440)
        const overflow = await page.evaluate(() =>
          ['#screenScroll','#screen','#sheetBox'].filter(sel => {
            const el = document.querySelector(sel)
            return el.clientWidth > 0 && el.scrollWidth > el.clientWidth + 1
          }))
        assert.deepEqual(overflow, [], hash+' 横向溢出 '+overflow)
        if (shots) {
          const file = hash.slice(1).replace(/[^a-zA-Z0-9-]/g,'_')+'.png'
          const phone = page.locator('#phone')
          await phone.screenshot({path:path.join(out,file), animations:'disabled'})
          const detail = await page.locator(sheet ? '#sheetBox' : '#screenScroll')
            .evaluate(el => el.scrollHeight - el.clientHeight)
          let more = ''
          if (detail > 1) {
            const full = 'full-'+file
            await page.addStyleTag({content: '#phone{height:auto!important;min-height:100%}#screenScroll{overflow:visible;flex:auto}.sheet{max-height:none!important}'})
            if (sheet) await phone.evaluate((el, extra) => {
              el.style.setProperty('min-height', (el.clientHeight+extra+60)+'px','important')
            },detail)
            await phone.screenshot({path:path.join(out,full), animations:'disabled'})
            more = '<a href="'+full+'">长图</a>'
          }
          cards.push('<article><a href="preview.html'+hash+'">'+escape(name)+'</a> '+more+
            '<small>'+escape(hash)+'</small><a href="'+file+'"><img loading="lazy" src="'+file+'"></a></article>')
        }
        if (sheet) {
          await page.keyboard.press('Escape')
          assert.ok(await page.locator('#sheetBox').isHidden(), hash)
          assert.ok(!page.url().includes('#sheet:'), hash)
        }
        count++
      }
    }
    // Exercise the source version too, including the old local path and actual controls.
    await page.goto(url('docs/muse-ui-preview.html')+'#vaccine')
    await page.waitForSelector('[data-x="vac-next"]')
    const month = await page.innerText('.cal-m')
    await page.click('[data-x="vac-next"]')
    assert.notEqual(await page.innerText('.cal-m'), month)
    await page.click('[data-x="vac-prev"]')
    assert.equal(await page.innerText('.cal-m'), month)
    await page.selectOption('#pageDir','record')
    assert.equal(await page.innerText('[data-sum-feed]'),'670')
    await page.click('[data-value="150"]')
    await page.click('[data-feed-confirm]')
    assert.equal(await page.innerText('[data-sum-feed]'),'820')
    await page.click('#undoBtn')
    assert.equal(await page.innerText('[data-sum-feed]'),'670')
    await page.click('[data-tab="diaper"]')
    assert.equal(new URL(page.url()).hash, '#sheet:detail?tab=diaper')
    await page.click('[data-detail-tab="sleep"]')
    assert.equal(new URL(page.url()).hash, '#sheet:detail?tab=sleep')
    await page.reload()
    assert.equal(await page.innerText('.sheet-title'), '睡眠详情')
    await page.keyboard.press('Escape')
    await page.selectOption('#pageDir','sheet:batch')
    await page.reload()
    await page.waitForSelector('[data-batch-addrow]')
    await page.keyboard.press('Escape')
    await page.click('[data-version="current"]')
    await page.reload()
    assert.equal(await page.locator('#phone.redesign').count(), 0)
    await page.goto(url('preview/index.html')+'#audit')
    await page.waitForURL('**/index.html#record')
    assert.deepEqual(errors, [])
    if (shots) {
      fs.writeFileSync(path.join(out, 'index.html'),
        '<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>小陶罐 · 页面总览</title>'+
        '<style>body{font:16px system-ui;background:#f7f3ec;color:#37251f;margin:4%}main{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(250px,100%),1fr));gap:26px}small{display:block;color:#795e56;margin:6px 0 12px}a{color:#963d2a;text-decoration:none;font-weight:600}img{width:100%;border-radius:12px}</style>'+
        '<h1>小陶罐 · 页面总览</h1><p>虚构数据 · 点击标题操作，点击截图放大。长图展开滚动内容。</p><main>'+cards.join('\n')+'</main></html>')
      console.log('本地截图总览 .ui-output/index.html')
    }
    console.log(count+' 个页面状态通过，旧入口、月份切换、喂奶与撤销、弹窗刷新、版本切换和无效地址通过')
  } finally { await browser.close() }
}
run().catch(error => { console.error(error); process.exitCode=1 })
