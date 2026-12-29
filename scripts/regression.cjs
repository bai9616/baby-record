// Run from any directory with Node 20+. Each suite gets isolated wx mocks.
const {readdirSync} = require('node:fs')
const path = require('node:path')
const {spawnSync} = require('node:child_process')
const root = path.resolve(__dirname, '..')
const suites = readdirSync(path.join(root, 'tests'))
  .filter(name => name.endsWith('.cjs') && name !== 'p0-web.cjs').sort()
if (process.env.TINYJAR_104) suites.push('../scripts/acceptance104.cjs')
else console.warn('SKIP acceptance104 - set TINYJAR_104 to fb7c98f miniprogram')
const failed = []
for (const name of suites) {
  console.log('\n=== ' + name + ' ===')
  const result = spawnSync(process.execPath, [path.join('tests', name)], {
    cwd: root, env: {...process.env, TZ: 'Asia/Shanghai'}, stdio: 'inherit', timeout: 120000
  })
  if (result.error || result.status !== 0) {
    failed.push(name)
    console.error(name, result.error?.message || result.signal || result.status)
  }
}
console.log('\n小程序回归通过 ' + (suites.length - failed.length) + '/' + suites.length)
if (failed.length || !suites.length) {
  console.error('未通过：' + (failed.join(', ') || '没有发现测试'))
  process.exitCode = 1
}
