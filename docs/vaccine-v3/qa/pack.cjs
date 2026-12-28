'use strict';
// 仅在构建机运行。输入为不含个人记录的随包静态资料。
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const file=path.join(__dirname,'..','小陶罐-分省疫苗内容库.json');
function pack(input){
  const rows=[],map=new Map();
  function collect(row){
    const key=JSON.stringify(row);
    if(!map.has(key)){map.set(key,rows.length);rows.push(row)}
    return map.get(key);
  }
  const {national,provinces,...common}=input;
  const refs=national.map(collect);
  const regions=provinces.map(({doses,...meta})=>({...meta,doseRefs:doses.map(collect)}));
  return {packFormat:1,common,rows,nationalRefs:refs,regions};
}
function unpack(pkg){
  assert.equal(pkg.packFormat,1);
  const resolve=i=>{assert(Number.isSafeInteger(i)&&i>=0&&i<pkg.rows.length);return structuredClone(pkg.rows[i])};
  return {...structuredClone(pkg.common), national:pkg.nationalRefs.map(resolve),
    provinces:pkg.regions.map(({doseRefs,...meta})=>({...structuredClone(meta),doses:doseRefs.map(resolve)}))};
}
if(require.main===module){
  const d=JSON.parse(fs.readFileSync(file,'utf8')),encoded=JSON.stringify(pack(d));
  assert.deepEqual(unpack(JSON.parse(encoded)),d);
  if(process.argv.length!==3)throw Error('请提供一个尚不存在的输出文件路径');
  fs.writeFileSync(path.resolve(process.argv[2]),encoded,{flag:'wx'});
  console.log('静态包已生成并通过逐项还原核对，共 '+Buffer.byteLength(encoded)+' 字节。');
}
module.exports={pack,unpack};

