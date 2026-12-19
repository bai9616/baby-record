// R-020 备份与恢复：纯逻辑，文件/存储/剪贴板由调用方注入，便于模拟测试。
// 全备份格式 {db, photos:{photoId:dataUrl}, meta}；旧全备份无 meta，旧轻备份就是 db 本身。

function photoRefs(db) {
  const refs = [];
  for (const r of (db && db.records) || []) {
    if (r.photoId || r.photoPath) refs.push(r);
  }
  return refs;
}

// 逐项读取照片。readPhoto(path)->Promise<dataUrl|null>，抛错也算失败。
async function buildFullBackup(db, readPhoto) {
  const refs = photoRefs(db);
  const photos = {};
  const failed = [];
  const seen = new Set();
  for (const r of refs) {
    if (!r.photoId || !r.photoPath) { failed.push(r.id); continue; }
    if (seen.has(r.photoId)) continue;
    seen.add(r.photoId);
    let data = null;
    try { data = await readPhoto(r.photoPath); } catch (e) { data = null; }
    if (isValidDataUrl(data)) photos[r.photoId] = data;
    else failed.push(r.id);
  }
  const expected = seen.size + refs.filter(r => !r.photoId || !r.photoPath).length;
  const ok = Object.keys(photos).length;
  const payload = {
    db, photos,
    meta: { kind: "full", expected, ok, failed: failed.length, complete: failed.length === 0 }
  };
  return { payload, expected, ok, failed };
}

function isValidDataUrl(s) {
  if (typeof s !== "string") return false;
  const m = s.match(/^data:image\/(jpeg|jpg|png|webp);base64,([A-Za-z0-9+/]+={0,2})$/);
  if (!m) return false;
  const b64 = m[2];
  if (b64.length < 16 || b64.length % 4 === 1) return false;
  // 解码头部魔数，挡住截断/损坏内容
  let head = "";
  try {
    const bin = typeof atob === "function" ? atob(b64.slice(0, 24)) : Buffer.from(b64.slice(0, 24), "base64").toString("binary");
    head = bin;
  } catch (e) { return false; }
  const c = i => head.charCodeAt(i);
  if (m[1] === "png") return c(0) === 0x89 && c(1) === 0x50 && c(2) === 0x4e && c(3) === 0x47;
  if (m[1] === "webp") return head.slice(0, 4) === "RIFF" && head.slice(8, 12) === "WEBP";
  return c(0) === 0xff && c(1) === 0xd8; // jpeg
}

// 校验备份结构。返回 {db, photos|null, photoCount, missing:[recordId], warnings:[]}
// photos 为 null 表示轻备份（不含照片）。结构不合法抛错，调用方不得覆盖原数据。
function validateBackup(parsed) {
  if (!parsed || typeof parsed !== "object") throw new Error("备份内容不是有效数据");
  let db = parsed, photos = null;
  if (parsed.db && typeof parsed.db === "object") {
    db = parsed.db;
    photos = parsed.photos && typeof parsed.photos === "object" ? parsed.photos : {};
  }
  if (!Array.isArray(db.records)) throw new Error("备份缺少记录列表");
  for (const r of db.records) {
    if (!r || typeof r !== "object" || !r.id || !r.type || typeof r.ts !== "number" || !isFinite(r.ts)) {
      throw new Error("备份里有损坏的记录");
    }
  }
  const warnings = [], missing = [];
  const refs = photoRefs(db);
  if (photos === null) {
    if (refs.length) warnings.push("这是轻备份，不含照片；恢复后 " + refs.length + " 条记录的照片将去掉");
  } else {
    for (const r of refs) {
      if (!r.photoId || !isValidDataUrl(photos[r.photoId])) missing.push(r.id);
    }
    if (missing.length) warnings.push("备份缺失或损坏 " + missing.length + " 张照片");
  }
  return { db, photos, photoCount: refs.length, missing, warnings };
}

// 恢复：先把新照片全部写到独立位置，全部成功才 commit 切换数据。
// 任一失败/提交失败：只清理本次写出的临时文件，原数据不动。
// deps: writePhoto(newId,dataUrl)->Promise<path>（失败抛错或返回空）, commit(db), cleanup(path), uid()
async function restoreBackup(parsed, deps) {
  const v = validateBackup(parsed);
  if (v.photos !== null && v.missing.length) {
    throw new Error("备份缺失或损坏 " + v.missing.length + " 张照片，已取消恢复，原数据未动");
  }
  const db = JSON.parse(JSON.stringify(v.db));
  const written = [];
  const idMap = {}; // 旧 photoId -> {photoId, photoPath}，共用照片只写一份
  try {
    for (const r of db.records) {
      if (!r.photoId && !r.photoPath) continue;
      if (v.photos === null) { delete r.photoId; delete r.photoPath; delete r.photoHash; continue; }
      if (!idMap[r.photoId]) {
        const newId = deps.uid();
        const path = await deps.writePhoto(newId, v.photos[r.photoId]);
        if (!path) throw new Error("照片写入失败");
        written.push(path);
        idMap[r.photoId] = { photoId: newId, photoPath: path };
      }
      const entry = idMap[r.photoId];
      r.photoId = entry.photoId;
      r.photoPath = entry.photoPath;
    }
    deps.commit(db); // 全部照片就绪后才切换；抛错走清理
  } catch (e) {
    for (const p of written) { try { deps.cleanup(p); } catch (_) {} }
    throw e;
  }
  return { records: db.records.length, photos: written.length, warnings: v.warnings };
}

module.exports = { photoRefs, buildFullBackup, validateBackup, restoreBackup, isValidDataUrl };
