// Build a self-contained offline preview from the same files used in development.
const fs = require('node:fs')
const path = require('node:path')
const root = path.join(__dirname, '../preview')
const read = name => fs.readFileSync(path.join(root, name), 'utf8')
const output = path.join(__dirname, '../.ui-output')
fs.mkdirSync(output, { recursive: true })
const html = read('index.html')
  .replace(/<link rel="stylesheet" href="([\w/.-]+\.css)">/g, (_, name) =>
    '<style>\n' + read(name) + '</style>')
  .replace(/<script src="([\w/.-]+\.js)"><\/script>/g, (_, name) =>
    '<script>\n' + read(name).replace(/<\/script/gi, '<\\/script') + '</script>')
if (/src="[^"]*\.js"|href="[^"]*\.css"|集中整改清单|data-goto="audit"/.test(html)) {
  throw Error('检查离线资源和页面目录')
}
fs.writeFileSync(path.join(output, 'preview.html'), html)
console.log('离线预览已生成 .ui-output/preview.html')
