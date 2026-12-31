// Only the delimited section is maintained by this command.
const fs = require('node:fs')
const file = require('node:path').resolve(__dirname, '../AGENTS.md')
const start = '<!-- lessons:start -->', end = '<!-- lessons:end -->'
function check(text) {
  if (text.split(start).length !== 2 || text.split(end).length !== 2 || text.indexOf(start) > text.indexOf(end)) throw Error('经验区标记异常')
  const entries = text.split(start)[1].split(end)[0].trim().split(/^#### /m)
  if (entries.shift() || !entries.length) throw Error('请核对经验区标题')
  const map = new Map()
  for (const entry of entries) {
    const [id, ...body] = entry.trim().split(/\r?\n/).filter(Boolean)
    if (!/^[\p{L}\p{N}._-]+$/u.test(id) || map.has(id)) throw Error('编号无效或重复 ' + id)
    if (body.length !== 4 || ['场景','经验','验收','证据'].some((k,i) => !body[i].startsWith('- '+k+'：') || !body[i].slice(5).trim())) throw Error('经验字段不完整 ' + id)
    map.set(id, entry.trim())
  }
  return map
}
const original = fs.readFileSync(file,'utf8')
const known = check(original)
const [cmd,...args] = process.argv.slice(2)
if (cmd === 'check') console.log('经验检查通过',known.size)
else if (cmd === 'add') {
  if (args.length !== 5 || args.some(v=>!v.trim() || /[\r\n<>]/.test(v))) throw Error('需要编号、场景、经验、验收、证据五个单行参数')
  const [id,...fields] = args.map(v=>v.trim())
  const nl = original.includes('\r\n')?'\r\n':'\n'
  const entry = [id,'',...['场景','经验','验收','证据'].map((k,i)=>'- '+k+'：'+fields[i])].join(nl)
  if (known.get(id) === entry) process.exit(0)
  if (known.has(id)) throw Error('请核对同编号条目，保留原证据')
  const updated = original.replace(end,()=>nl+'#### '+entry+nl+end)
  check(updated)
  const tmp = file+'.'+process.pid+'.tmp'
  fs.writeFileSync(tmp,updated,{flag:'wx'})
  if (fs.readFileSync(file,'utf8') !== original) throw Error('文档已变化，停止覆盖')
  fs.renameSync(tmp,file)
} else throw Error('使用 add 或 check，详见 AGENTS.md')
