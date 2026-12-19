// R-021-01（第二次整改）照片副本待清理任务：持久化多项队列，不再只存一个页面变量。
// 两张照片连续 unlink 失败都保留，重启后读回可逐项重试；成功逐项移除并落盘，
// 重试前核对共用引用（文件已被现存记录引用则不删、任务作废移除）。
// 存储可注入便于 Node 测试：storage={get(key),set(key,value)}，默认 wx 本地存储。
const KEY = "baby-record-pending-cleanup-v1";

function defaultStorage() {
  return {
    get: k => wx.getStorageSync(k),
    set: (k, v) => wx.setStorageSync(k, v)
  };
}
function normalize(raw) {
  // 兼容旧形态：单个路径字符串 / 字符串数组 / {path} 数组；其余一律空队列
  const list = typeof raw === "string" && raw ? [raw] : Array.isArray(raw) ? raw : [];
  const seen = new Set(), out = [];
  for (const item of list) {
    const path = typeof item === "string" ? item : item && item.path;
    if (path && !seen.has(path)) { seen.add(path); out.push({ path }); }
  }
  return out;
}
function loadQueue(storage) {
  try { return normalize((storage || defaultStorage()).get(KEY)); }
  catch (e) { return []; }
}
function saveQueue(list, storage) {
  try { (storage || defaultStorage()).set(KEY, list); } catch (e) { /* 落盘失败仍保留内存队列供本次重试 */ }
  return list;
}
function enqueue(path, storage) {
  const list = loadQueue(storage);
  if (path && !list.some(x => x.path === path)) list.push({ path });
  return saveQueue(list, storage);
}

let inFlight = null;
// deps: deleteFile(path)->Promise<boolean>, isReferenced(path)->boolean, storage（可选）
// 返回 {removed:[path], referenced:[path], remaining:[path]}
function retryAll(deps) {
  if (inFlight) return inFlight; // 重复点击/重复重试不并发重复 unlink
  const run = (async () => {
    const removed = [], referenced = [];
    // 逐项移除时重读队列再落盘，避免覆盖重试期间新入队的任务
    const removeOne = path =>
      saveQueue(loadQueue(deps.storage).filter(x => x.path !== path), deps.storage);
    for (const item of loadQueue(deps.storage)) {
      if (deps.isReferenced && deps.isReferenced(item.path)) {
        referenced.push(item.path);
        removeOne(item.path);
        continue;
      }
      let ok = false;
      try { ok = await deps.deleteFile(item.path); } catch (e) { ok = false; }
      if (ok) {
        removed.push(item.path);
        // 成功逐项移除并立即落盘，中途退出/重启不丢已完成进度、也不重复删
        removeOne(item.path);
      }
    }
    return { removed, referenced, remaining: loadQueue(deps.storage).map(x => x.path) };
  })();
  inFlight = run;
  const clear = () => { if (inFlight === run) inFlight = null; };
  run.then(clear, clear);
  return run;
}

module.exports = { KEY, loadQueue, saveQueue, enqueue, retryAll };
