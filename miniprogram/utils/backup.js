// R-020 备份与恢复：纯逻辑，文件/存储/剪贴板由调用方注入，便于模拟测试。
// 全备份格式 {db, photos:{photoId:dataUrl}, meta}；旧全备份无 meta，旧轻备份就是 db 本身。
// D-59 meta.version 为备份格式版本（当前 1）：高于已知版本或未知 kind 的备份
// 在校验阶段即明确提示并安全拒绝，绝不静默接受后丢字段覆盖旧库。
const BACKUP_VERSION = 1;

function photoRefs(db) {
  const refs = [];
  for (const r of (db && db.records) || []) {
    if (r.type === "photo" || r.photoId || r.photoPath) refs.push(r);
  }
  return refs;
}

function validRef(r) {
  return [r.photoId, r.photoPath].every(v => typeof v === "string" && v.trim());
}

function incomplete() {
  throw Object.assign(new Error("照片清单不完整，请保留原件"), {code:"FILE_INCOMPLETE"});
}

function inspectBackup(db) {
  if (!db || !Array.isArray(db.records)) incomplete();
  const paths = new Map(), conflicts = new Set();
  const refs = photoRefs(db);
  for (const r of refs) {
    if (!validRef(r)) incomplete();
    if (paths.has(r.photoId) && paths.get(r.photoId) !== r.photoPath) conflicts.add(r.photoId);
    paths.set(r.photoId, r.photoPath);
  }
  if (conflicts.size) throw Object.assign(new Error("照片编号冲突，请保留原件"), {
    code:"PHOTO_CONFLICT", count:conflicts.size
  });
  validateBackup(db);
  return {recordCount:db.records.length, referenceCount:refs.length,
    fileCount:new Set(paths.values()).size, photoIdCount:paths.size};
}

// 仅检查引用与内嵌文件。保存后仍须独立选回、解码并试恢复。
function verifyPhotoManifest(payload) {
  const {db, photos, meta} = payload;
  const info = inspectBackup(db);
  if (!photos || typeof photos !== "object" || Array.isArray(photos) ||
      Object.keys(photos).length !== info.photoIdCount) incomplete();
  // 旧 v1 只有 kind/version。缺省计数从实际引用重建，已有计数必须一致。
  const counts = {complete:true, failed:0, expected:info.photoIdCount, ok:info.photoIdCount};
  if (meta && Object.keys(counts).some(k => meta[k] !== undefined && meta[k] !== counts[k])) incomplete();
  validateBackup(payload);
  const files = new Map();
  for (const {photoId, photoPath} of photoRefs(db)) {
    if (!Object.prototype.hasOwnProperty.call(photos, photoId) || !isValidDataUrl(photos[photoId])) incomplete();
    if (files.has(photoPath) && files.get(photoPath) !== photos[photoId]) incomplete();
    files.set(photoPath, photos[photoId]);
  }
  return info;
}

// 逐项读取照片。readPhoto(path)->Promise<dataUrl|null>，抛错也算失败。
async function buildFullBackup(db, readPhoto) {
  const source = db, snapshot = JSON.stringify(source);
  db = JSON.parse(snapshot);
  const refs = photoRefs(db);
  const photos = Object.create(null);
  const failed = [];
  const seen = new Set();
  for (const r of refs) {
    if (!validRef(r)) { failed.push(r.id); continue; }
    if (seen.has(r.photoId)) {
      const first = refs.find(x => x.photoId === r.photoId);
      if (first && first.photoPath !== r.photoPath) failed.push(r.id);
      continue;
    }
    seen.add(r.photoId);
    let data = null;
    try { data = await readPhoto(r.photoPath); } catch (e) { data = null; }
    if (isValidDataUrl(data)) photos[r.photoId] = data;
    else failed.push(r.id);
  }
  const expected = seen.size + refs.filter(r => !validRef(r)).length;
  if (JSON.stringify(source) !== snapshot) failed.push("STALE_SNAPSHOT");
  const ok = Object.keys(photos).length;
  const payload = {
    db, photos,
    meta: { kind: "full", version: BACKUP_VERSION, expected, ok, failed: failed.length, complete: failed.length === 0 }
  };
  if (!failed.length) verifyPhotoManifest(payload);
  return { payload, expected, ok, failed };
}

// R-020-02 纯 JS base64 解码，不依赖 atob/Buffer（微信小程序环境不保证有）。
const B64 = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/"
function decodeBase64(b64) {
  if (typeof b64 !== "string" || b64.length % 4 === 1) return null;
  const clean = b64.replace(/=+$/, "");
  const out = new Uint8Array(Math.floor(clean.length * 3 / 4));
  let acc = 0, bits = 0, n = 0;
  for (let i = 0; i < clean.length; i++) {
    const v = B64.indexOf(clean[i]);
    if (v < 0) return null;
    acc = (acc << 6) | v; bits += 6;
    if (bits >= 8) { bits -= 8; out[n++] = (acc >> bits) & 0xff; }
  }
  return out.subarray(0, n);
}

// R-020-01 全部实际解码校验：走完整文件结构，截断正文（哪怕文件头正确）也判损坏。
function isCompleteJpeg(b) {
  if (b.length < 4 || b[0] !== 0xff || b[1] !== 0xd8) return false;
  let i = 2, sawSof = false, sawSos = false;
  while (i < b.length) {
    if (b[i] !== 0xff) return false;
    let marker = b[i + 1];
    while (marker === 0xff) { i++; marker = b[i + 1]; } // 填充字节
    if (marker === 0xd9) return sawSof && sawSos && i + 2 === b.length; // EOI 必须在文件末尾
    if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) { i += 2; continue; } // 无长度段
    if (i + 4 > b.length) return false;
    const len = (b[i + 2] << 8) | b[i + 3];
    if (len < 2 || i + 2 + len > b.length) return false; // 段被截断
    if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) sawSof = true;
    i += 2 + len;
    if (marker === 0xda) { // SOS 后是熵编码数据，扫到 EOI，FF00 为转义、FFD0-D7 为重启标记
      sawSos = true;
      while (i < b.length) {
        if (b[i] !== 0xff) { i++; continue; }
        const m2 = b[i + 1];
        if (m2 === 0x00 || (m2 >= 0xd0 && m2 <= 0xd7)) { i += 2; continue; }
        break;
      }
    }
  }
  return false; // 没走到 EOI：截断
}
function isCompletePng(b) {
  const sig = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
  if (b.length < 8 || sig.some((v, i) => b[i] !== v)) return false;
  let i = 8, sawIhdr = false, sawIdat = false;
  while (i + 8 <= b.length) {
    const len = (b[i] * 16777216) + (b[i + 1] << 16) + (b[i + 2] << 8) + b[i + 3];
    const type = String.fromCharCode(b[i + 4], b[i + 5], b[i + 6], b[i + 7]);
    if (i + 12 + len > b.length) return false; // 块被截断
    if (!sawIhdr && type !== "IHDR") return false;
    if (type === "IHDR") sawIhdr = true;
    if (type === "IDAT") sawIdat = true;
    i += 12 + len;
    if (type === "IEND") return sawIhdr && sawIdat && i === b.length;
  }
  return false;
}
function isCompleteWebp(b) {
  if (b.length < 20) return false;
  const tag = (o, n) => String.fromCharCode(...b.subarray(o, o + n));
  if (tag(0, 4) !== "RIFF" || tag(8, 4) !== "WEBP") return false;
  const riffSize = b[4] | (b[5] << 8) | (b[6] << 16) | (b[7] * 16777216);
  if (riffSize !== b.length - 8) return false; // 声明长度与实际不符：截断/损坏
  let i = 12, sawImage = false;
  while (i + 8 <= b.length) {
    const type = tag(i, 4);
    const len = b[i + 4] | (b[i + 5] << 8) | (b[i + 6] << 16) | (b[i + 7] * 16777216);
    if (i + 8 + len > b.length) return false;
    if (type === "VP8 " || type === "VP8L" || type === "VP8X") sawImage = true;
    i += 8 + len + (len % 2);
  }
  return sawImage && i >= b.length;
}

function isValidDataUrl(s) {
  if (typeof s !== "string") return false;
  const m = s.match(/^data:image\/(jpeg|jpg|png|webp);base64,([A-Za-z0-9+/]+={0,2})$/);
  if (!m) return false;
  const bytes = decodeBase64(m[2]);
  if (!bytes || bytes.length < 16) return false;
  if (m[1] === "png") return isCompletePng(bytes);
  if (m[1] === "webp") return isCompleteWebp(bytes);
  return isCompleteJpeg(bytes);
}

// 校验备份结构。返回 {db, photos|null, photoCount, missing:[recordId], warnings:[]}
// photos 为 null 表示轻备份（不含照片）。结构不合法抛错，调用方不得覆盖原数据。
function validateBackup(parsed) {
  if (!parsed || typeof parsed !== "object") throw new Error("备份内容不是有效数据");
  // D-59 先查版本/类型再碰数据：未知高版本、未知 kind、损坏版本字段一律拒绝，
  // 调用方据此弹窗提示且不覆盖旧库、不写照片文件。无 meta 的旧备份照常兼容。
  const meta = parsed.meta;
  if (meta !== undefined) {
    if (!meta || typeof meta !== "object") throw new Error("备份版本信息损坏");
    if (meta.kind !== undefined && meta.kind !== "full") {
      throw new Error("未知备份类型（" + String(meta.kind) + "），当前版本无法恢复，请升级小程序后再试");
    }
    if (meta.version !== undefined) {
      if (typeof meta.version !== "number" || !isFinite(meta.version) ||
          Math.floor(meta.version) !== meta.version || meta.version < 0) {
        throw new Error("备份版本信息损坏");
      }
      if (meta.version > BACKUP_VERSION) {
        throw new Error("备份版本过新（v" + meta.version + "），当前版本最高支持 v" +
          BACKUP_VERSION + "，请升级小程序后再恢复");
      }
    }
  }
  let db = parsed, photos = null;
  if (parsed.db && typeof parsed.db === "object") {
    db = parsed.db;
    photos = parsed.photos && typeof parsed.photos === "object" ? parsed.photos : {};
  }
  if (!Array.isArray(db.records)) throw new Error("备份缺少记录列表");
  const plain = v => !!v && typeof v === "object" && !Array.isArray(v);
  if (db.baby !== undefined && !plain(db.baby)) throw new Error("备份档案格式损坏，已取消恢复");
  for (const k of ["vaccines","checkupsDone","reminderDone","suggestionOff","folic","checklist","vaccinePlan"])
    if (db[k] !== undefined && !plain(db[k])) throw new Error("备份数据格式损坏，已取消恢复");
  for (const k of ["reminders","customVaccines","feedPresets"])
    if (db[k] !== undefined && !Array.isArray(db[k])) throw new Error("备份数据格式损坏，已取消恢复");
  if (db.sleepingStart !== undefined && db.sleepingStart !== null &&
      (typeof db.sleepingStart !== "number" || !isFinite(db.sleepingStart)))
    throw new Error("备份睡眠状态损坏，已取消恢复");
  if (db.schemaVersion !== undefined && (!Number.isInteger(db.schemaVersion) || db.schemaVersion > 1))
    throw new Error("备份数据版本过新，已取消恢复");
  if (meta && meta.complete === false) throw new Error("这是不完整备份，已取消恢复，原数据未动");
  const seenIds = new Set(), photoPaths = Object.create(null);
  for (const r of db.records) {
    if (!plain(r) || typeof r.id !== "string" || typeof r.type !== "string" ||
        typeof r.ts !== "number" || !isFinite(r.ts) || seenIds.has(r.id)) {
      throw new Error("备份里有损坏或重复的记录");
    }
    seenIds.add(r.id);
    if (r.photoId && r.photoPath) {
      if (photoPaths[r.photoId] && photoPaths[r.photoId] !== r.photoPath)
        throw new Error("备份照片编号冲突，已取消恢复，原数据未动");
      photoPaths[r.photoId] = r.photoPath;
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

// R-020-01（第二次整改）实际解码成像：结构遍历只能证明文件没截断，证明不了能显示
//（如 JPEG 编码表损坏、长度头尾不变，结构校验仍通过但解码失败）。
// 解码器接口可注入：deps.decodeImage(path)->Promise<true|{width,height}>，
// 抛错/返回假值/尺寸非正/超时都算损坏。未注入时默认用小程序 wx.getImageInfo
// 对临时文件逐张实际解码；两者都不可用则拒绝恢复（无法确认能显示就不提交）。
function wxImageDecoder(wxApi) {
  return path => new Promise((resolve, reject) => {
    if (!wxApi || typeof wxApi.getImageInfo !== "function") {
      reject(new Error("当前环境无法验证照片能否显示")); return;
    }
    wxApi.getImageInfo({
      src: path,
      success: res => {
        if (res && res.width > 0 && res.height > 0) resolve(res);
        else reject(new Error("照片无法解码显示"));
      },
      fail: () => reject(new Error("照片无法解码显示"))
    });
  });
}
async function decodeWithTimeout(decodeImage, path, timeoutMs) {
  const ms = timeoutMs > 0 ? timeoutMs : 10000;
  let timer = null;
  try {
    const result = await Promise.race([
      Promise.resolve().then(() => decodeImage(path)),
      new Promise((_, reject) => {
        timer = setTimeout(() => reject(new Error("照片解码校验超时")), ms);
      })
    ]);
    const ok = result === true ||
      (result && typeof result === "object" && result.width > 0 && result.height > 0);
    if (!ok) throw new Error("照片无法解码显示");
  } finally { if (timer) clearTimeout(timer); }
}

// 恢复：先把新照片全部写到独立位置、逐张实际解码校验，全部成功才 commit 切换数据。
// 任一失败/解码失败或超时/提交失败：只清理本次写出的临时文件，原数据不动。
// deps: writePhoto(newId,dataUrl)->Promise<path>（失败抛错或返回空）, commit(db),
//       cleanup(path), uid(), decodeImage(path)（可选，见上）, decodeTimeoutMs（可选）
async function restoreBackup(parsed, deps) {
  const v = validateBackup(parsed);
  if (v.photos !== null && v.missing.length) {
    throw new Error("备份缺失或损坏 " + v.missing.length + " 张照片，已取消恢复，原数据未动");
  }
  if (v.photos !== null) verifyPhotoManifest(parsed);
  const db = JSON.parse(JSON.stringify(v.db));
  const written = [];
  const idMap = Object.create(null); // 旧 photoId -> {photoId, photoPath}，共用照片只写一份
  const decodeImage = deps.decodeImage ||
    (typeof wx !== "undefined" ? wxImageDecoder(wx) : null);
  try {
    for (const r of db.records) {
      if (!r.photoId && !r.photoPath) continue;
      if (v.photos === null) { delete r.photoId; delete r.photoPath; delete r.photoHash; continue; }
      if (!idMap[r.photoId]) {
        // 保留已有结构校验（截断等先拦下），再写临时文件逐张实际解码成像
        if (!isValidDataUrl(v.photos[r.photoId])) throw new Error("备份照片损坏，已取消恢复，原数据未动");
        if (!decodeImage) throw new Error("无法验证照片能否显示，已取消恢复，原数据未动");
        const newId = deps.uid();
        const path = await deps.writePhoto(newId, v.photos[r.photoId]);
        if (!path) throw new Error("照片写入失败");
        written.push(path);
        try {
          await decodeWithTimeout(decodeImage, path, deps.decodeTimeoutMs);
        } catch (e) {
          throw new Error("备份照片无法解码显示（" + (e && e.message ? e.message : "解码失败") +
            "），已取消恢复，原数据未动");
        }
        idMap[r.photoId] = { photoId: newId, photoPath: path };
      }
      const entry = idMap[r.photoId];
      r.photoId = entry.photoId;
      r.photoPath = entry.photoPath;
    }
    deps.commit(db); // 全部照片写好且解码通过后才切换；抛错走清理
  } catch (e) {
    for (const p of written) { try { await deps.cleanup(p); } catch (_) {} }
    throw e;
  }
  return { records: db.records.length, photos: written.length, warnings: v.warnings };
}

module.exports = { BACKUP_VERSION, photoRefs, inspectBackup, verifyPhotoManifest, buildFullBackup, validateBackup, restoreBackup, isValidDataUrl, decodeBase64, wxImageDecoder, decodeWithTimeout };
