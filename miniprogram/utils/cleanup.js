// R-021-01 照片副本待清理任务：持久化多项队列，逐项重试。
// 第三次整改（GPT 第二次复审两项）：
// 1. 文件归属：执行删除前核对自有照片目录，只删 USER_DATA_PATH/photos/<id>.jpg
//    （photo.js savePixels、store.js savePhotoFile/writePhotoBase64 均写此目录此命名）。
//    非照片路径/目录外路径不触发删除，并从队列移除作废——它们永远不会变成自有照片，
//    留着只会无限重试；移除只是丢弃任务，不动文件本身。目录无法确定时不删也不丢弃，留待下次。
// 2. 落盘失败：set 抛错不再吞掉。任务保留在内存（unsaved），loadQueue 合并内存与已落盘
//    队列，页面当次重读即可重试；已移除但未落盘的用 tombstone 防重读复活。
//    写入恢复后，下一次 loadQueue/saveQueue 即把合并队列落盘，重启后仍可清理。
//    isSaveFailed() 供页面明确提示保存失败。
// 第四次整改（GPT 第三次复审三项边界）：
// 3. 文件已清理但队列移除未落盘、重启后任务复现：retryAll 删除失败时用 fileExists
//    核对，文件明确已不存在视为清理完成移出队列；仍存在/无法确认则留队重试。
// 4. 读取旧队列失败（get 抛错）时只暂存增量、绝不整表 set 覆盖未知旧队列；
//    读取恢复后 loadQueue 合并已落盘与内存增量再落盘，旧任务不丢。
// 存储可注入便于 Node 测试：storage={get(key),set(key,value)}，默认 wx 本地存储。
const KEY = "baby-record-pending-cleanup-v1";
const DEFAULT_STORAGE = {}; // 默认 wx 存储的内存状态键（注入存储按对象身份区分）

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

// ---- 文件归属 ----
function photoDir(userDataPath) {
  let base = userDataPath;
  if (base === undefined) {
    try { base = typeof wx !== "undefined" && wx.env && wx.env.USER_DATA_PATH; } catch (e) { base = ""; }
  }
  if (!base || typeof base !== "string") return "";
  return base.replace(/\/+$/, "") + "/photos";
}
function isOwnPhoto(path, userDataPath) {
  const dir = photoDir(userDataPath);
  if (!dir || typeof path !== "string" || !path.startsWith(dir + "/")) return false;
  // 自有照片命名恒为 <id>.jpg 且在 photos 目录直下：子目录、..、其它扩展名一律不算
  return /^[A-Za-z0-9_-]+\.jpg$/.test(path.slice(dir.length + 1));
}

// ---- 内存保留与落盘状态（按存储身份分开，注入的新存储对象模拟重启不带内存）----
const states = new Map();
function stateFor(storage) {
  const key = storage || DEFAULT_STORAGE;
  let s = states.get(key);
  if (!s) {
    s = { unsaved: new Map(), removed: new Set(), saveFailed: false, lastError: null, effective: null, readFailed: false };
    states.set(key, s);
  }
  return s;
}
function isSaveFailed(storage) { return stateFor(storage).saveFailed; }
function dirty(s) { return s.unsaved.size > 0 || s.removed.size > 0; }

function loadQueue(storage) {
  const s = stateFor(storage);
  let persisted = null;
  try { persisted = normalize((storage || defaultStorage()).get(KEY)); }
  catch (e) { persisted = null; }
  if (persisted === null) {
    // 读不到已落盘队列：标记 readFailed，返回内存中的有效队列（没有则空）；
    // 此后 saveQueue 只暂存增量、绝不整表 set 覆盖未知的旧队列（第四次整改边界二）
    s.readFailed = true;
    return (s.effective || [...s.unsaved.values()]).map(x => ({ path: x.path }));
  }
  s.readFailed = false; // 读取恢复：下方合并已落盘队列与内存增量，dirty 时落盘
  const seen = new Set(), out = [];
  for (const item of persisted) {
    if (s.removed.has(item.path) || seen.has(item.path)) continue;
    seen.add(item.path); out.push(item);
  }
  for (const item of s.unsaved.values()) {
    if (!seen.has(item.path) && !s.removed.has(item.path)) { seen.add(item.path); out.push({ path: item.path }); }
  }
  s.effective = out.map(x => ({ path: x.path }));
  if (dirty(s)) {
    // 写入已恢复则趁读队列时落盘合并结果；仍失败保留内存状态，下次再试
    try {
      (storage || defaultStorage()).set(KEY, s.effective);
      s.unsaved.clear(); s.removed.clear(); s.saveFailed = false; s.lastError = null;
    } catch (e) { s.saveFailed = true; s.lastError = e; }
  }
  return out.map(x => ({ path: x.path }));
}
function stageDelta(s, next) {
  // 按与上一有效队列的差异记内存增量，loadQueue 合并后当次可重试、恢复后落盘
  const prev = s.effective || [];
  const nextPaths = new Set(next.map(x => x.path));
  for (const item of next) {
    if (!prev.some(x => x.path === item.path)) { s.unsaved.set(item.path, { path: item.path }); s.removed.delete(item.path); }
  }
  for (const item of prev) {
    if (!nextPaths.has(item.path)) { s.unsaved.delete(item.path); s.removed.add(item.path); }
  }
  // 上一有效队列未知（如直接 saveQueue）时，整表按未落盘保留
  if (!s.effective) for (const item of next) s.unsaved.set(item.path, { path: item.path });
}
function saveQueue(list, storage) {
  const s = stateFor(storage);
  const next = normalize(list);
  if (s.readFailed) {
    // 未读到旧队列：只暂存增量，不 set 整表以免覆盖未知的已落盘任务；
    // 读取恢复后 loadQueue 合并旧队列与增量再落盘（第四次整改边界二）
    stageDelta(s, next);
    s.saveFailed = true;
    s.effective = next.map(x => ({ path: x.path }));
    return next;
  }
  try {
    (storage || defaultStorage()).set(KEY, next);
    s.unsaved.clear(); s.removed.clear(); s.saveFailed = false; s.lastError = null;
  } catch (e) {
    stageDelta(s, next); // 落盘失败：任务留内存，页面明确提示保存失败
    s.saveFailed = true; s.lastError = e;
  }
  s.effective = next.map(x => ({ path: x.path }));
  return next;
}
// D-49 入队即设防：自有目录可知时，明确外部路径（目录外/子目录/非 JPG）拒绝入队，
// 返回未变更的当前队列，不落盘；目录暂时未知（userDataPath 传空，或未传且
// wx.env.USER_DATA_PATH 不可用）时无法判定归属，暂存待重试，目录恢复后 retryAll
// 再判定：自有路径正常清理，外部路径作废移除且不触发删除。
function enqueue(path, storage, userDataPath) {
  const list = loadQueue(storage);
  if (!path) return list;
  if (photoDir(userDataPath) && !isOwnPhoto(path, userDataPath)) return list;
  if (!list.some(x => x.path === path)) list.push({ path });
  return saveQueue(list, storage);
}

let inFlight = null;
// deps: deleteFile(path)->Promise<boolean>, isReferenced(path)->boolean,
//       fileExists(path)->Promise<true|false|null>（可选：文件是否仍在，null=无法确认）,
//       storage（可选）, userDataPath（可选，默认 wx.env.USER_DATA_PATH）
// 返回 {removed, gone, referenced, rejected, remaining, saveFailed}
// rejected = 非自有照片路径，已从队列移除作废、未触发删除；目录未知时不删不丢弃，留在 remaining。
// gone = 删除失败但文件明确已不存在（如上次已删、队列移除未落盘重启复现），视为清理完成移出队列；
//        文件仍在或无法确认则留队重试（第四次整改边界一）。
function retryAll(deps) {
  if (inFlight) return inFlight; // 重复点击/重复重试不并发重复 unlink
  const run = (async () => {
    const removed = [], gone = [], referenced = [], rejected = [];
    const dirKnown = !!photoDir(deps.userDataPath);
    // 逐项移除时重读队列再落盘，避免覆盖重试期间新入队的任务
    const removeOne = path =>
      saveQueue(loadQueue(deps.storage).filter(x => x.path !== path), deps.storage);
    for (const item of loadQueue(deps.storage)) {
      if (dirKnown && !isOwnPhoto(item.path, deps.userDataPath)) {
        rejected.push(item.path);
        removeOne(item.path); // 作废移除防无限重试；文件本身不动
        continue;
      }
      if (!dirKnown) continue; // 无法核对归属：不删、不丢弃
      if (deps.isReferenced && deps.isReferenced(item.path)) {
        referenced.push(item.path);
        removeOne(item.path);
        continue;
      }
      let ok = false;
      try { ok = await deps.deleteFile(item.path); } catch (e) { ok = false; }
      if (ok) {
        removed.push(item.path);
        // 成功逐项移除并立即落盘（失败则内存 tombstone 防复活），重启不重复删
        removeOne(item.path);
      } else if (deps.fileExists) {
        // 删除失败先核对文件是否还在：明确已不存在 = 上次已清理、只是队列移除未落盘，
        // 视为清理完成移出队列；仍在/无法确认则留队（第四次整改边界一）
        let exists = null;
        try { exists = await deps.fileExists(item.path); } catch (e) { exists = null; }
        if (exists === false) {
          gone.push(item.path);
          removeOne(item.path);
        }
      }
    }
    return {
      removed, gone, referenced, rejected,
      remaining: loadQueue(deps.storage).map(x => x.path),
      saveFailed: isSaveFailed(deps.storage)
    };
  })();
  inFlight = run;
  const clear = () => { if (inFlight === run) inFlight = null; };
  run.then(clear, clear);
  return run;
}

module.exports = { KEY, loadQueue, saveQueue, enqueue, retryAll, isOwnPhoto, photoDir, isSaveFailed };
