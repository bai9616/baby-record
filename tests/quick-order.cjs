const a=require('node:assert/strict'),q=require('../miniprogram/utils/quickOrder')
let saved,fail=false,writes=0
const page={...q.methods,data:{},setData(v){Object.assign(this.data,v)}}
global.wx={getStorageSync:()=>saved,setStorageSync(k,v){a.equal(k,'tinyjar-quick-order-v1');if(fail)throw Error();saved=v;writes++},showToast(){},createSelectorQuery(){return {in(){return this},selectAll(){return this},boundingClientRect(fn){let y=10;fn(page.quickList.map(id=>{const height=id==='feed'?190:100;const top=y;y+=height+10;return {dataset:{id},top,height,bottom:y-10}}).reverse());return this},exec(){}}}}
function drag(id,dy,cancel=false){
 page.beginQuick({currentTarget:{dataset:{id}},touches:[{clientY:40}]})
 page.moveQuick({touches:[{clientY:40+dy}]})
 cancel?page.cancelQuick():page.endQuick()
}
page.loadQuickOrder();a.deepEqual(page.quickList,['sleep','feed','diaper'])
drag('sleep',600);page.loadQuickOrder();a.deepEqual(page.quickList,['feed','diaper','sleep'])
drag('sleep',-600,true);a.equal(writes,1)
drag('sleep',-600);a.deepEqual(page.quickList,q.defaults)
drag('diaper',-150);a.deepEqual(page.quickList,['sleep','diaper','feed'])
fail=true;drag('feed',-700);a.deepEqual(page.quickList,['sleep','diaper','feed'])
saved=['feed','feed','sleep'];page.loadQuickOrder();a.deepEqual(page.quickList,q.defaults)
console.log('quick order OK')
