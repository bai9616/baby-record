// R-046 第一阶段（Muse UI 侧）：备份/恢复界面逻辑与模拟接口。
// 边界：本文件不读写的生产数据、不 require backup.js、不做真实恢复写入。
// Codex 核心接入时以 docs/R-046/接口契约.md 的契约替换 createMockBackupService，
// 页面只依赖契约方法：exportBackup / previewRestore / confirmRestore 与 onProgress 回调。
"use strict";

const ERRORS = {
  CANCELLED: "已取消，未做任何修改",
  FILE_TOO_LARGE: "备份文件过大，请确认选的是小陶罐备份文件，原数据未动",
  BAD_FORMAT: "这不是有效的小陶罐备份文件，原数据未动",
  WRONG_PASSWORD: "密码不正确，无法打开这份备份，原数据未动",
  NO_SPACE: "手机空间不足，请清理后重试，原数据未动",
  MISSING_VOLUME: "备份缺少分卷文件（缺卷），请补齐全部文件后重试，原数据未动",
  PREVIEW_EXPIRED: "差异预览已过期，请重新预览后再确认，原数据未动",
  PASSWORD_WEAK: "密码至少 12 个字符，且要包含字母和数字",
  PASSWORD_MISMATCH: "两次输入的密码不一致",
  NOT_ACKED: "请先勾选确认：密码忘记后无法找回",
  NOT_CONNECTED: "正式恢复待 Codex 核心接入，本阶段未接入、不会写入任何数据",
  BUSY: "正在处理，请勿重复点击",
  UNKNOWN: "操作失败，原数据未动，请重试"
};
function errorMessage(code) { return ERRORS[code] || ERRORS.UNKNOWN; }
function makeError(code) { const e = new Error(errorMessage(code)); e.code = code; return e; }

function passwordStrength(pw) {
  pw = String(pw || "");
  let score = 0;
  if (pw.length >= 12) score++;
  if (/[A-Za-z]/.test(pw) && /\d/.test(pw)) score++;
  if (pw.length >= 16 && /[^A-Za-z0-9]/.test(pw)) score++;
  return { score, label: ["太弱", "可用", "较强", "强"][score] };
}
// acked 必须严格为 true 才算知晓不可找回；失败保留输入由页面负责，本函数纯校验。
function validatePassword(pw, confirm, acked) {
  const errors = [];
  pw = String(pw || ""); confirm = String(confirm || "");
  if (pw.length < 12 || !(/[A-Za-z]/.test(pw) && /\d/.test(pw))) errors.push("PASSWORD_WEAK");
  if (pw !== confirm) errors.push("PASSWORD_MISMATCH");
  if (acked !== true) errors.push("NOT_ACKED");
  return { ok: errors.length === 0, errors, strength: passwordStrength(pw) };
}

function formatBytes(n) {
  n = Number(n);
  if (!isFinite(n) || n < 0) return "未知大小";
  if (n < 1024) return n + " B";
  if (n < 1024 * 1024) return (n / 1024).toFixed(1) + " KB";
  return (n / 1024 / 1024).toFixed(2) + " MB";
}

// 差异预览呈现：只整理 Codex 核心返回的 diff，不自行判定数据合并。
// diff 契约见 docs/R-046/接口契约.md；冲突默认保留本机，界面不得默认覆盖。
function summarizeDiff(diff) {
  if (!diff || typeof diff !== "object" || Array.isArray(diff)) throw makeError("BAD_FORMAT");
  const num = v => (typeof v === "number" && isFinite(v) && v >= 0 ? Math.floor(v) : 0);
  const added = num(diff.added), overwrite = num(diff.overwrite),
    conflict = num(diff.conflict), photos = num(diff.photos);
  const rows = [
    { key: "added", label: "新增记录", value: added, note: "备份里有、本机没有" },
    { key: "overwrite", label: "将更新记录", value: overwrite, note: "同编号以备份为准（正式恢复时）" },
    { key: "conflict", label: "冲突记录", value: conflict, note: "默认保留本机，不自动覆盖" },
    { key: "photos", label: "照片", value: photos, note: "含报告照片引用" }
  ];
  return {
    rows, added, overwrite, conflict, photos,
    total: added + overwrite + conflict,
    timeRange: typeof diff.timeRange === "string" ? diff.timeRange : "",
    createdAt: typeof diff.createdAt === "string" ? diff.createdAt : "",
    hasConflict: conflict > 0
  };
}

// 进度状态机：idle -> running -> success|failed|cancelled；终态锁定，reset 才回 idle。
// 百分比只增不减并夹在 0..100；running 期间重复 start 返回 BUSY（防连点）。
function createProgress() {
  let state = "idle", percent = 0, message = "";
  return {
    get state() { return state; },
    get percent() { return percent; },
    get message() { return message; },
    get busy() { return state === "running"; },
    start(msg) {
      if (state === "running") throw makeError("BUSY");
      state = "running"; percent = 0; message = msg || "处理中…";
      return this.snapshot();
    },
    update(p, msg) {
      if (state !== "running") return this.snapshot();
      const v = Math.max(0, Math.min(100, Number(p) || 0));
      if (v > percent) percent = v;
      if (msg) message = msg;
      return this.snapshot();
    },
    finish(kind, msg) {
      if (state !== "running") return this.snapshot();
      state = ["success", "failed", "cancelled"].includes(kind) ? kind : "failed";
      if (state === "success") percent = 100;
      if (msg) message = msg;
      return this.snapshot();
    },
    reset() { state = "idle"; percent = 0; message = ""; return this.snapshot(); },
    snapshot() { return { state, percent, message, busy: state === "running" }; }
  };
}

// 模拟服务：确定性虚构数据，零写入（writes 恒为 0，供测试断言）。
// opts: { delay(ms, 默认0), scenario: 'ok'|'wrong-password'|'bad-format'|'too-large'|
//   'no-space'|'missing-volume'|'preview-expired'|'cancelled', failWith: 错误码 }
// scenario/failWith 为模拟错误注入点（仅联调与测试），正式核心按同一错误码抛错。
function createMockBackupService(opts) {
  opts = opts || {};
  const delay = typeof opts.delay === "number" ? opts.delay : 0;
  const wait = () => delay > 0 ? new Promise(r => setTimeout(r, delay)) : Promise.resolve();
  const steps = async (onProgress, list) => {
    for (const [p, m] of list) { if (onProgress) onProgress(p, m); await wait(); }
  };
  const service = {
    mock: true, writes: 0,
    async exportBackup(input) {
      input = input || {};
      const v = validatePassword(input.password, input.confirm, input.acked);
      if (!v.ok) throw makeError(v.errors[0]);
      if (opts.failWith) throw makeError(opts.failWith);
      if (opts.scenario === "no-space") throw makeError("NO_SPACE");
      if (opts.scenario === "cancelled") throw makeError("CANCELLED");
      await steps(input.onProgress, [[20, "正在整理记录（模拟）…"], [60, "正在加密（模拟）…"], [90, "正在生成文件（模拟）…"]]);
      return { mock: true, fileName: "xiaotaoguan-backup-mock.json", size: 2048,
        createdAt: "模拟数据", tempFilePath: "" };
    },
    async previewRestore(input) {
      input = input || {};
      if (!input.file || !input.file.name) throw makeError("BAD_FORMAT");
      if (typeof input.file.size === "number" && input.file.size > 200 * 1024 * 1024)
        throw makeError("FILE_TOO_LARGE");
      if (opts.failWith) throw makeError(opts.failWith);
      if (opts.scenario === "bad-format") throw makeError("BAD_FORMAT");
      if (opts.scenario === "too-large") throw makeError("FILE_TOO_LARGE");
      if (opts.scenario === "missing-volume") throw makeError("MISSING_VOLUME");
      if (opts.scenario === "preview-expired") throw makeError("PREVIEW_EXPIRED");
      if (opts.scenario === "no-space") throw makeError("NO_SPACE");
      if (opts.scenario === "cancelled") throw makeError("CANCELLED");
      if (opts.scenario === "wrong-password" || !input.password) throw makeError("WRONG_PASSWORD");
      await steps(input.onProgress, [[30, "正在读取备份（模拟）…"], [70, "正在比对差异（模拟）…"]]);
      return summarizeDiff({ added: 3, overwrite: 1, conflict: 1, photos: 2,
        timeRange: "模拟：2026-12-01 至 2026-12-21", createdAt: "模拟数据" });
    },
    // 本阶段硬边界：正式恢复未接，确认一律拒绝且零写入。
    async confirmRestore() { throw makeError("NOT_CONNECTED"); }
  };
  return service;
}

module.exports = { ERRORS, errorMessage, makeError, passwordStrength, validatePassword,
  formatBytes, summarizeDiff, createProgress, createMockBackupService };
