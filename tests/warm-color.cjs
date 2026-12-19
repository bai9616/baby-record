// R-034 奶油杏桃暖色永久回归：色值验收与跨页分类一致（静态核对，无真机渲染）
const fs = require('node:fs')
const path = require('node:path')
const assert = require('node:assert')
const root = path.resolve(__dirname, '..')
const read = p => fs.readFileSync(path.join(root, p), 'utf8')
const app = JSON.parse(read('miniprogram/app.json'))
const journeyJson = JSON.parse(read('miniprogram/pages/journey/journey.json'))
const appWxss = read('miniprogram/app.wxss')
const journeyWxss = read('miniprogram/pages/journey/journey.wxss')
const journeyWxml = read('miniprogram/pages/journey/journey.wxml')
const timelineWxss = read('miniprogram/pages/timeline/timeline.wxss')
const timelineWxml = read('miniprogram/pages/timeline/timeline.wxml')

// 页面/导航/下拉背景与标签色
assert.strictEqual(app.window.backgroundColor, '#FFF8EF')
assert.strictEqual(app.window.navigationBarBackgroundColor, '#FFF8EF')
assert.strictEqual(app.window.navigationBarTextStyle, 'black')
assert.strictEqual(app.tabBar.backgroundColor, '#FFF8EF')
assert.strictEqual(app.tabBar.color, '#795E56')
assert.strictEqual(app.tabBar.selectedColor, '#A44230')
assert.strictEqual(journeyJson.navigationBarBackgroundColor, '#FFF8EF', '时光页不得绿色顶栏覆盖')

// 主按钮杏桃底配暖棕字，不用白字；次按钮/待办浅杏底配陶土红字
assert.ok(/\.primary-btn \{[^}]*background: #FF9870; color: #4A302B/.test(appWxss))
assert.ok(/\.orange\{background:#FF9870;color:#4A302B/.test(journeyWxss))
assert.ok(/\.plain\{background:#FFE7DC;color:#A44230/.test(journeyWxss))
assert.ok(/\.pending\{[^}]*background:#FFE7DC;[^}]*color:#A44230/.test(journeyWxss))
assert.ok(/\.remind\{color:#A44230;background:#FFE7DC/.test(journeyWxss))
// 禁用按钮浅杏底辅助字
assert.ok(appWxss.includes('.primary-btn[disabled]{background:#FFE7DC;color:#795E56}'))
assert.ok(journeyWxss.includes('.orange[disabled]{background:#FFE7DC;color:#795E56'))
// 正文/辅助/链接/当前站/选中分段
assert.ok(/page \{\s*background: #FFF8EF;\s*color: #4A302B/.test(appWxss))
assert.ok(appWxss.includes('#795E56') && !appWxss.includes('#9a7f78'))
assert.ok(journeyWxss.includes('.link,picker{color:#A44230'))
assert.ok(journeyWxss.includes('.station.active{color:#A44230}'))
assert.ok(/\.seg-btn\.on \{ background: #FF9870; color: #4A302B; border-color: #A44230/.test(appWxss))
// 开关杏桃色
assert.ok(journeyWxml.includes('color="#FF9870"') && !journeyWxml.includes('#ff7a59'))

// 分类色按类别固定、跨页一致，不按位置 nth-child 换色
assert.ok(!journeyWxss.includes('nth-child'), '分类按钮不得按排序位置换色')
for (const k of ['feed', 'diaper', 'vaccine', 'growth', 'sleep', 'note', 'period', 'checkup', 'kick']) {
  const j = journeyWxss.match(new RegExp('\\.act-' + k + '[^}]*\\{background:(#[0-9A-Fa-f]{6});color:(#[0-9A-Fa-f]{6})\\}'))
  const t = timelineWxss.match(new RegExp('\\.qbtn\\.act-' + k + '[^}]*\\{background:(#[0-9A-Fa-f]{6});color:(#[0-9A-Fa-f]{6})\\}'))
  assert.ok(j && t, k + ' 两页均须有分类色')
  assert.strictEqual(j[1] + j[2], t[1] + t[2], k + ' 跨页颜色一致')
}
assert.ok(journeyWxml.includes('class="act-{{item.k}}"'))
assert.ok(timelineWxml.includes('class="qbtn act-{{item.k}}"'))
console.log('warm-color ok')
