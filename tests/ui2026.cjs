// Muse UI2026 前端自测（虚构数据）：node tests/ui2026.cjs
const assert = require('assert')
const fs = require('fs')
const U = require('../miniprogram/utils/ui2026.js')
let n = 0
const ok = (cond, name) => { assert(cond, name); n++; console.log('ok', name) }

// 喂养三类过滤
ok(JSON.stringify(U.FEEDING_MODES) === JSON.stringify(['奶粉', '混合喂养', '母乳']), '喂养大类只有三种')
ok(!U.feedTypes('奶粉').some(t => ['亲喂', '母乳瓶喂'].includes(t)), '选奶粉隐藏亲喂/母乳瓶喂')
ok(!U.showPumping('奶粉') && !U.showBreastTimer('奶粉'), '选奶粉隐藏吸奶/亲喂计时')
ok(U.feedTypes('母乳').includes('亲喂') && U.showPumping('母乳'), '母乳显示亲喂/吸奶')
ok(U.feedTypes('混合喂养').length === 5, '混合喂养五种单条类型')

// 阶段边界
ok(U.stageOfDate('2026-10-01', '2026-10-01') === 'birth', '出生当天=出生')
ok(U.stageOfDate('2026-12-29', '2026-10-01') === 'infant', '婴儿期')
ok(U.stageOfDate('2027-12-01', '2026-10-01') === 'toddler', '幼儿期')
ok(U.stageOfDate('2030-01-01', '2026-10-01') === 'preschool', '学龄前')
ok(U.ageText('2026-12-29', '2026-10-01').includes('出生第 90 天'), '日卡摘要出生天数')

// 汇总与喝水不计奶量
const s = U.summary('2026-12-29')
ok(s.milk === 670 && s.diaper === 4, '汇总奶量670/尿布4')
U.state.records.push({ id: 'w1', date: '2026-12-29', time: '10:00', type: 'feed', sub: '喝水', amount: 30, minutes: 0 })
ok(U.summary('2026-12-29').milk === 670, '喝水不计奶量')

// 趋势尿布分小便大便，混合双计
const t = U.trend(['2026-12-29'])[0]
ok(t.wet === 3 && t.dirty === 2, '尿布趋势小便3大便2（混合双计）')

// 待办到期/未到期
ok(U.dueTodos('2026-12-29').some(x => x.text.includes('剪指甲')), '到期进今日待办')
ok(!U.dueTodos('2026-12-29').some(x => x.date === '2026-12-31'), '未到期不进今日待办')

// 日历标记与观察期
const m = U.dayMarks('2026-12-02')
ok(m.vaccine && m.watch, '疫苗日+观察期标记')
ok(U.dayMarks('2026-12-31').todo, '待办紫点标记')
ok(U.watchOf('乙肝 · 第2针').may.includes('发热'), '每针观察预标注')

// 源码静态检查：删除项不出现、关键入口存在、零生产写入
const src = ['journey', 'record', 'me', 'onboarding']
  .flatMap(p => ['wxml','js'].map(x => fs.readFileSync(__dirname + '/../miniprogram/pages/ui/' + p + '/' + p + '.' + x, 'utf8'))).join('\n')
for (const bad of ['个人记录', '一起记」', '继续使用原家庭空间', '汇总一键复制', '加照片', '记成长', '改疫苗'])
  ok(!src.includes(bad), '不出现：' + bad)
for (const good of ['照片', '成长', '待办', '疫苗', '打完观察期', '按上次记', '撤销', '今日待办'])
  ok(src.includes(good), '存在入口：' + good)
const js = fs.readFileSync(__dirname + '/../miniprogram/utils/ui2026.js', 'utf8')
ok(!js.includes('baby-record-v1') && !js.includes('wx.cloud') && !js.includes('setStorage'), '零生产写入')
const app = JSON.parse(fs.readFileSync(__dirname + '/../miniprogram/app.json', 'utf8'))
ok(app.tabBar.list.length === 3 && app.tabBar.list.map(x => x.text).join() === '时光,记录,我的', '底栏三栏')
console.log('\n全部通过', n, '项（模拟自测，非真机）')
