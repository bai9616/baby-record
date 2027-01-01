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
assert.strictEqual(app.window.backgroundColor, '#FDFBF7')
assert.strictEqual(app.window.navigationBarBackgroundColor, '#FDFBF7')
assert.strictEqual(app.window.navigationBarTextStyle, 'black')
assert.strictEqual(app.tabBar.backgroundColor, '#FDFBF7')
assert.strictEqual(app.tabBar.color, '#795E56')
assert.strictEqual(app.tabBar.selectedColor, '#A44230')
assert.strictEqual(journeyJson.navigationBarBackgroundColor, '#FDFBF7', '时光页不得绿色顶栏覆盖')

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
assert.ok(/page \{\s*background: #FDFBF7;\s*color: #4A302B/.test(appWxss))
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
assert.ok(!timelineWxml.includes('class="qbtn act-{{item.k}}"'),'定稿记录页不再重复成长与家庭工具箱')
assert.ok(timelineWxml.includes('class="quickStack"'),'保留记录页高频功能分类')
console.log('warm-color ok')

// R-034-02 疫苗体检状态文字对比度（白底普通文字至少 4.5:1）
const vaccineJs = read('miniprogram/pages/vaccine/vaccine.js')
const vaccineWxml = read('miniprogram/pages/vaccine/vaccine.wxml')
function lum(hex) {
  const c = hex.slice(1).match(/../g).map(h => parseInt(h, 16) / 255)
    .map(v => v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4))
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]
}
const contrastOnWhite = hex => 1.05 / (lum(hex) + 0.05)
// 儿保：已做 #14755E / 待做 #A44230 / 未到 #795E56
assert.ok(vaccineJs.includes('color: rec ? "#14755E" : (now >= due ? "#A44230" : "#795E56")'), '儿保状态色须为已做深绿/待做陶土红/未到辅助色')
// 自定义疫苗：已打 #14755E / 待打 #795E56（状态文字，非圆点底色）
assert.ok(vaccineWxml.includes("color:{{item.done ? '#14755E' : '#795E56'}}"), '自定义疫苗已打文字须为深绿')
// 状态文字不得残留浅色 #e0a83c / #4caf7d（圆点语义绿底色除外）
assert.ok(!/color:[^}]*#e0a83c/i.test(vaccineJs + vaccineWxml), '状态文字不得用 #e0a83c')
assert.ok(!/color:\{\{[^}]*#4caf7d/i.test(vaccineWxml), '状态文字不得用 #4caf7d')
for (const [label, hex] of [['未到', '#795E56'], ['待做', '#A44230'], ['已做', '#14755E'], ['自定义已打', '#14755E'], ['待打', '#795E56']]) {
  assert.ok(contrastOnWhite(hex) >= 4.5, label + ' ' + hex + ' 白底对比度须 ≥4.5:1，实际 ' + contrastOnWhite(hex).toFixed(2))
}
console.log('warm-color R-034-02 ok')

// R-034-01 底部导航选中态：两项实心/描边两态图标，去色靠形状区分
assert.strictEqual(app.tabBar.list.length, 3, 'tabBar 三项')
assert.deepStrictEqual(app.tabBar.list.map(i => i.text), ['时光', '记录', '我的'], 'tabBar 顺序不变')
for (const item of app.tabBar.list) {
  assert.ok(item.iconPath, item.text + ' 须有 iconPath（未选中描边）')
  assert.ok(item.selectedIconPath, item.text + ' 须有 selectedIconPath（选中实心）')
  assert.notStrictEqual(item.iconPath, item.selectedIconPath, item.text + ' 选中/未选中图标文件须不同')
  for (const rel of [item.iconPath, item.selectedIconPath]) {
    const file = path.join(root, 'miniprogram', rel)
    assert.ok(fs.existsSync(file), '图标文件须存在：miniprogram/' + rel)
    const buf = fs.readFileSync(file)
    assert.ok(buf.length > 0 && buf.length <= 40 * 1024, rel + ' 须 ≤40KB')
    // PNG 签名 + IHDR 宽高 81×81
    assert.strictEqual(buf.toString('hex', 0, 8), '89504e470d0a1a0a', rel + ' 须为 PNG')
    assert.strictEqual(buf.readUInt32BE(16), 81, rel + ' 宽须 81px')
    assert.strictEqual(buf.readUInt32BE(20), 81, rel + ' 高须 81px')
  }
  // 两态内容须不同（实心 vs 描边），不得同图冒充
  const a = fs.readFileSync(path.join(root, 'miniprogram', item.iconPath))
  const b = fs.readFileSync(path.join(root, 'miniprogram', item.selectedIconPath))
  assert.ok(!a.equals(b), item.text + ' 两态图标内容须不同')
}
console.log('warm-color R-034-01 ok')
