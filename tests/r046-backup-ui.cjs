// R-046 第一阶段（虚构隔离样本）：模拟接口契约/密码/差异预览/进度/异常/零写入。
const assert = require("assert");
const fs = require("fs"), path = require("path");
const UI = require("../miniprogram/utils/backupUi.js");
const root = path.resolve(__dirname, "..");
const read = p => fs.readFileSync(path.join(root, p), "utf8");

(async () => {
  // 密码校验：弱/不一致/未确认不可找回（acked 严格 true，字符串不算）
  assert.deepStrictEqual(UI.validatePassword("short1", "short1", true).errors, ["PASSWORD_WEAK"]);
  assert.ok(UI.validatePassword("abcdefgh1234", "abcdefgh1235", true).errors.includes("PASSWORD_MISMATCH"));
  assert.ok(UI.validatePassword("abcdefgh1234", "abcdefgh1234", "true").errors.includes("NOT_ACKED"));
  assert.ok(UI.validatePassword("abcdefgh1234", "abcdefgh1234", undefined).errors.includes("NOT_ACKED"));
  assert.strictEqual(UI.validatePassword("abcdefgh1234", "abcdefgh1234", true).ok, true);
  assert.strictEqual(UI.passwordStrength("abcdefgh1234").label, "较强");
  assert.strictEqual(UI.formatBytes(2048), "2.0 KB");
  assert.strictEqual(UI.formatBytes(-1), "未知大小");

  // 差异预览呈现：冲突默认保留本机文案、坏形状拒绝、负数归零
  const d = UI.summarizeDiff({ added: 3, overwrite: 1, conflict: 2, photos: 4, timeRange: "x" });
  assert.strictEqual(d.total, 6); assert.strictEqual(d.hasConflict, true);
  assert.ok(d.rows.find(r => r.key === "conflict").note.includes("保留本机"));
  assert.strictEqual(UI.summarizeDiff({ added: -5 }).added, 0);
  assert.throws(() => UI.summarizeDiff(null), e => e.code === "BAD_FORMAT");
  assert.throws(() => UI.summarizeDiff([1]), e => e.code === "BAD_FORMAT");

  // 进度状态机：防连点、百分比只增、终态锁定、reset
  const p = UI.createProgress();
  p.start("a"); assert.throws(() => p.start("b"), e => e.code === "BUSY");
  p.update(60); p.update(30); assert.strictEqual(p.percent, 60);
  p.update(999); assert.strictEqual(p.percent, 100);
  p.finish("success"); assert.strictEqual(p.state, "success");
  p.update(10); assert.strictEqual(p.percent, 100);
  p.reset(); assert.strictEqual(p.state, "idle"); assert.strictEqual(p.busy, false);
  const p2 = UI.createProgress(); p2.start(); p2.finish("cancelled");
  assert.strictEqual(p2.state, "cancelled");

  // 模拟接口：导出/预览走进度回调；确认恢复未接入且零写入
  const svc = UI.createMockBackupService();
  const seen = [];
  const out = await svc.exportBackup({ password: "abcdefgh1234", confirm: "abcdefgh1234",
    acked: true, onProgress: (pc) => seen.push(pc) });
  assert.strictEqual(out.mock, true); assert.ok(seen.length >= 3 && seen[seen.length - 1] <= 100);
  await assert.rejects(svc.exportBackup({ password: "x", confirm: "x", acked: true }),
    e => e.code === "PASSWORD_WEAK");
  const diff = await svc.previewRestore({ file: { name: "b.json", size: 1024 }, password: "abcdefgh1234" });
  assert.ok(diff.total > 0 && diff.rows.length === 4);
  await assert.rejects(svc.previewRestore({ file: { name: "b.json" }, password: "" }),
    e => e.code === "WRONG_PASSWORD");
  await assert.rejects(svc.previewRestore({ file: { name: "b.json", size: 999 * 1024 * 1024 }, password: "x" }),
    e => e.code === "FILE_TOO_LARGE");
  await assert.rejects(UI.createMockBackupService({ scenario: "bad-format" })
    .previewRestore({ file: { name: "b.json" }, password: "x" }), e => e.code === "BAD_FORMAT");
  await assert.rejects(UI.createMockBackupService({ scenario: "no-space" })
    .exportBackup({ password: "abcdefgh1234", confirm: "abcdefgh1234", acked: true }),
    e => e.code === "NO_SPACE");
  await assert.rejects(svc.confirmRestore({ diff }), e => e.code === "NOT_CONNECTED");
  assert.strictEqual(svc.writes, 0, "模拟阶段零写入");

  // 异常文案齐全且都声明原数据未动/未修改（取消与忙除外）
  for (const code of ["FILE_TOO_LARGE", "BAD_FORMAT", "WRONG_PASSWORD", "NO_SPACE", "NOT_CONNECTED"])
    assert.ok(UI.errorMessage(code).includes("未"), code);
  assert.strictEqual(UI.errorMessage("NOPE"), UI.ERRORS.UNKNOWN);

  // 页面边界：不 require backup.js/store、不写存储、恢复按钮标注未接入、设置入口与页面注册
  const page = read("miniprogram/pages/backup/backup.js");
  assert.ok(!page.includes("utils/backup.js") && !page.includes("utils/store.js"), "不碰核心与生产数据");
  assert.ok(!/setStorage|clearStorage|save\(/.test(page), "页面零写入");
  assert.ok(page.includes("chooseMessageFile") && page.includes("shareFileMessage"));
  const wxml = read("miniprogram/pages/backup/backup.wxml");
  assert.ok(wxml.includes("待 Codex 核心接入") && wxml.includes("无法找回"));
  assert.ok(read("miniprogram/pages/settings/settings.wxml").includes("openBackup"));
  assert.ok(JSON.parse(read("miniprogram/app.json")).pages.includes("pages/backup/backup"));
  // backup.js 未被本阶段改动入口引用新增（文件本身不动，靠提交范围核对）
  console.log("r046-backup-ui ok");
})().catch(e => { console.error(e); process.exit(1); });
