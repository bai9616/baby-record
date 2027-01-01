// Render the confirmed icon row at every legacy viewport and font scale.
const { chromium } = require('playwright')
const assert = require('node:assert/strict')
const read = file => require('fs').readFileSync(__dirname + '/../miniprogram/' + file, 'utf8')
const xml = read('pages/journey/journey.wxml')
const tools=xml.split('class="jarTools museTools">')[1].split('\n    </view>')[0]
const titles=[...tools.matchAll(/aria-label="([^"]+)"[^>]*>([^<]+)</g)].filter(x=>x[1]!=='产检')
assert.deepEqual(titles.map(x=>x[1]),['照片','待办','成长','疫苗','日历'])
const row='<div class="jarTools museTools">'+titles.map(x=>'<div role="button">'+x[2]+'</div>').join('')+'</div>'
const js=read('pages/journey/journey.js')
assert.match(js,/itemList:\['📸 拍照','📷 从相册选','📁 从文件导入'\]/)
assert.match(js,/this.pick\(\['camera','album','file'\]\[tapIndex\]\)/)
const hint = xml.match(/class="card welcome".*?\?'[^']*':'([^']+)'/)[1]
const css = read('app.wxss') + read('pages/journey/journey.wxss')
async function test() {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH })
  try {
    const page = await browser.newPage()
    for (const width of [320,375,390,402,414,440]) {
      await page.setViewportSize({width,height:600})
      for (const scale of [1,1.4]) {
        const style = css.replace(/view(?=\s*[{,])/g,'div').replace(/(font-size:\s*)?([\d.]+)rpx/g, (_,font,n) =>
          (font || '') + n * width / 750 * (font ? scale : 1) + 'px')
        await page.setContent(`<style>body{margin:0}page{display:block}
          button:not([size]){width:184px;padding:8px 24px;box-sizing:border-box;border:none}
          ${style}</style><page><div class="page">${row}<div class="card welcome">${hint}</div></div></page>`)
        const valid = await page.evaluate(() => {
          const buttons=[...document.querySelectorAll('[role="button"]')]
          const parent=document.querySelector('.museTools').getBoundingClientRect()
          const first=buttons[0].getBoundingClientRect()
          const welcome=document.querySelector('.welcome')
          return welcome.scrollWidth<=welcome.clientWidth&&buttons.length===5&&buttons.every((el,i)=>{
            const r=el.getBoundingClientRect()
            return r.top===first.top&&r.height>=44&&r.width>=44&&r.left>=parent.left-1&&
              r.right<=parent.right+1&&r.right<=innerWidth&&r.width===first.width&&
              (!i||buttons[i-1].getBoundingClientRect().right<=r.left)&&el.scrollWidth<=el.clientWidth
          })
        })
        assert.ok(valid, 'journey layout '+width+'px × '+scale)
      }
    }
    console.log('12 journey layout cases passed')
  } finally { await browser.close() }
}
test().catch(e => {console.error(e);process.exitCode=1})
