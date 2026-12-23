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

  // ===== 页面级挂载（R-046-UI-01/02/03，Codex 初审 88 分整改）=====
  // 挂载真实 Page 定义 + 模拟 wx + 可控 Promise；只用虚构样本，零生产写入。
  let pageDef = null;
  const wxCalls = { modal: [], storageWrites: 0, choose: null };
  global.Page = def => { pageDef = def; };
  global.wx = {
  getAccountInfoSync:()=>({miniProgram:{envVersion:"develop"}}),
    chooseMessageFile(opts) { wxCalls.choose = opts; },
    shareFileMessage() {},
    showModal(opts) { wxCalls.modal.push(opts); },
    setStorageSync() { wxCalls.storageWrites++; },
    setStorage() { wxCalls.storageWrites++; },
    clearStorageSync() { wxCalls.storageWrites++; },
    removeStorageSync() { wxCalls.storageWrites++; }
  };
  delete require.cache[require.resolve("../miniprogram/pages/backup/backup.js")];
  require("../miniprogram/pages/backup/backup.js");
  assert.ok(pageDef, "Page 定义已挂载");
  const tick = () => new Promise(r => setImmediate(r));
  const deferred = () => { let res, rej; const promise = new Promise((a, b) => { res = a; rej = b; });
    return { promise, resolve: res, reject: rej }; };
  const fakeDiff = tag => UI.summarizeDiff({ added: tag, overwrite: 0, conflict: 0, photos: 0 });
  function mount(service) {
    const inst = Object.assign({}, pageDef);
    inst.data = JSON.parse(JSON.stringify(pageDef.data));
    inst.setData = function (patch) { Object.assign(this.data, patch); };
    inst.onLoad();
    if (service) inst.service = service;
    return inst;
  }
  const input = (inst, k, v) => inst.onInput({ currentTarget: { dataset: { k } }, detail: { value: v } });
  function pick(inst, name, size) {
    inst.pickFile();
    assert.ok(wxCalls.choose, "已调起文件选择器");
    wxCalls.choose.success({ tempFiles: [{ name, size: size == null ? 1024 : size, path: "/tmp/" + name }] });
    wxCalls.choose = null;
  }
  async function previewOk(inst, tag) {
    inst.service = { writes: 0, previewRestore: async () => fakeDiff(tag || 3),
      exportBackup: async () => ({}), confirmRestore: async () => { throw UI.makeError("NOT_CONNECTED"); } };
    await inst.preview();
    assert.ok(inst.data.diff, "预览成功应有 diff");
    return inst.data.diff;
  }

  // UI-01 复现路径：选 a.json、非空密码预览成功、onHide 清密、空密码重试失败，
  // 旧 diff 不得与密码错误并存，也不可确认；文件保留可重试。
  {
    const inst = mount(UI.createMockBackupService());
    pick(inst, "a.json");
    input(inst, "pw", "abcdefgh1234");
    assert.ok(inst.data.strength.includes("强度"), "输入备份密码有强度提示");
    input(inst, "restorePw", "abcdefgh1234");
    await inst.preview();
    assert.ok(inst.data.diff, "非空密码预览成功");
    inst.onHide();
    assert.strictEqual(inst.data.restorePw, "", "onHide 清恢复密码");
    assert.strictEqual(inst.data.pw, "", "onHide 清备份密码");
    assert.strictEqual(inst.data.strength, "", "onHide 同步清失效强度提示");
    assert.strictEqual(inst.data.diff, null, "UI-01 onHide 作废旧 diff");
    assert.strictEqual(inst.data.fileName, "a.json", "保留可重试文件");
    inst.service = UI.createMockBackupService();
    await inst.preview(); // 空密码重试
    assert.ok(inst.data.error.includes("密码不正确"), "空密码重试报密码错误");
    assert.strictEqual(inst.data.diff, null, "UI-01 密码错误不得与旧 diff 并存");
    assert.notStrictEqual(inst.data.progress && inst.data.progress.state, "success", "失败无成功进度");
    const modals = wxCalls.modal.length;
    inst.confirmRestore();
    assert.strictEqual(wxCalls.modal.length, modals, "失效预览不可确认（不弹确认框）");
    assert.ok(inst.data.error.includes("失效") || inst.data.error.includes("重新预览"), "提示重新预览");
  }
  // UI-01：改恢复密码、换文件、重新预览开始、预览失败均作废旧 diff；选择器取消不误换/不清。
  {
    const inst = mount(); pick(inst, "a.json"); input(inst, "restorePw", "abcdefgh1234");
    await previewOk(inst);
    input(inst, "restorePw", "abcdefgh12345");
    assert.strictEqual(inst.data.diff, null, "UI-01 改密作废旧 diff");
    await previewOk(inst);
    pick(inst, "b.json");
    assert.strictEqual(inst.data.fileName, "b.json");
    assert.strictEqual(inst.data.diff, null, "UI-01 换文件作废旧 diff");
    await previewOk(inst);
    inst.pickFile(); wxCalls.choose.fail({ errMsg: "chooseMessageFile:fail cancel" }); wxCalls.choose = null;
    assert.strictEqual(inst.data.fileName, "b.json", "选择器取消不误换文件");
    assert.ok(inst.data.diff, "选择器取消不清已有有效 diff");
    // 重新预览开始即作废；随后失败也不得恢复旧 diff
    const d = deferred();
    inst.service = { writes: 0, previewRestore: () => d.promise };
    const pending = inst.preview();
    assert.strictEqual(inst.data.diff, null, "UI-01 重新预览开始作废旧 diff");
    assert.strictEqual(inst.data.busy, true);
    d.reject(UI.makeError("WRONG_PASSWORD")); await pending;
    assert.strictEqual(inst.data.diff, null, "UI-01 预览失败无旧 diff");
    assert.ok(inst.data.error.includes("密码不正确"));
    assert.strictEqual(inst.data.busy, false);
    // 强度提示随密码清空同步清理
    input(inst, "pw", "abcdefgh1234"); assert.ok(inst.data.strength);
    input(inst, "pw", ""); assert.strictEqual(inst.data.strength, "", "清密码同步清强度提示");
  }
  // UI-02：A 取消后 B 先成功、A 后成功不得回填；旧进度回调不得改新任务。
  {
    const inst = mount(); pick(inst, "a.json"); input(inst, "restorePw", "abcdefgh1234");
    await previewOk(inst, 1);
    const a = deferred(), b = deferred(); let aProgress = null, call = 0;
    inst.service = { writes: 0, previewRestore: inp => { call++;
      if (call === 1) { aProgress = inp.onProgress; return a.promise; } return b.promise; } };
    const pa = inst.preview();
    assert.strictEqual(inst.data.diff, null, "再预览时旧结果区已作废");
    inst.cancelPreview();
    assert.strictEqual(inst.data.busy, false); assert.strictEqual(inst.data.diff, null);
    input(inst, "restorePw", "abcdefgh1234");
    const pb = inst.preview();
    assert.strictEqual(inst.data.busy, true);
    aProgress(99, "旧任务进度");
    assert.notStrictEqual(inst.data.progress.percent, 99, "UI-02 旧进度回调不改新任务");
    b.resolve(fakeDiff(7)); await pb;
    assert.strictEqual(inst.data.diff.added, 7, "B 成功回填");
    assert.strictEqual(inst.data.busy, false);
    a.resolve(fakeDiff(1)); await pa; await tick();
    assert.strictEqual(inst.data.diff.added, 7, "UI-02 A 后成功不得覆盖 B");
    assert.strictEqual(inst.data.progress.state, "success");
    assert.strictEqual(inst.data.error, "");
  }
  // UI-02：A 取消后 B 进行中、A 后失败不得报错/解除 B 的锁；连续点击只起一个任务。
  {
    const inst = mount(); pick(inst, "a.json"); input(inst, "restorePw", "abcdefgh1234");
    const a = deferred(), b = deferred(); let call = 0;
    inst.service = { writes: 0, previewRestore: () => (++call === 1 ? a.promise : b.promise) };
    const pa = inst.preview();
    inst.preview(); inst.preview(); // 连续点击
    assert.strictEqual(call, 1, "UI-02 连续点击只起一个预览任务");
    inst.cancelPreview();
    input(inst, "restorePw", "abcdefgh1234");
    const pb = inst.preview();
    assert.strictEqual(call, 2);
    a.reject(UI.makeError("WRONG_PASSWORD")); await pa; await tick();
    assert.strictEqual(inst.data.busy, true, "UI-02 A 后失败不得解除 B 的锁");
    assert.strictEqual(inst.data.error, "", "UI-02 A 后失败不得报错");
    assert.strictEqual(inst.data.diff, null);
    b.resolve(fakeDiff(5)); await pb;
    assert.strictEqual(inst.data.diff.added, 5); assert.strictEqual(inst.data.busy, false);
  }
  // UI-02：换文件乱序、onHide/onUnload 后旧任务不得回填。
  {
    const inst = mount(); pick(inst, "a.json"); input(inst, "restorePw", "abcdefgh1234");
    const a = deferred();
    inst.service = { writes: 0, previewRestore: () => a.promise };
    const pa = inst.preview();
    pick(inst, "b.json"); // 预览进行中换文件
    assert.strictEqual(inst.data.fileName, "b.json");
    assert.strictEqual(inst.data.diff, null);
    a.resolve(fakeDiff(9)); await pa; await tick();
    assert.strictEqual(inst.data.diff, null, "UI-02 换文件后旧任务不得回填");
    assert.strictEqual(inst.data.busy, false);
    // onHide 中途隐藏
    input(inst, "restorePw", "abcdefgh1234");
    const c = deferred();
    inst.service = { writes: 0, previewRestore: () => c.promise };
    const pc = inst.preview();
    inst.onHide();
    c.resolve(fakeDiff(2)); await pc; await tick();
    assert.strictEqual(inst.data.diff, null, "UI-02 onHide 后旧任务不得回填");
    assert.strictEqual(inst.data.busy, false);
    // onUnload 中途卸载
    input(inst, "restorePw", "abcdefgh1234");
    const e = deferred();
    inst.service = { writes: 0, previewRestore: () => e.promise };
    const pe = inst.preview();
    if (typeof inst.onUnload === "function") inst.onUnload();
    e.reject(UI.makeError("NO_SPACE")); await pe; await tick();
    assert.strictEqual(inst.data.diff, null, "UI-02 onUnload 后旧任务不得回填/报错");
    assert.strictEqual(inst.data.error, "");
    assert.strictEqual(inst.data.busy, false);
  }
  // UI-03：缺卷/预览过期/空间不足/错误密码/文件过大/取消（模拟错误注入）。
  // 每例先有有效 diff，再失败：无错误成功提示、无旧确认、零写入。
  for (const [scenario, code] of [["missing-volume", "MISSING_VOLUME"],
      ["preview-expired", "PREVIEW_EXPIRED"], ["no-space", "NO_SPACE"],
      ["wrong-password", "WRONG_PASSWORD"], ["too-large", "FILE_TOO_LARGE"],
      ["cancelled", "CANCELLED"]]) {
    assert.ok(UI.ERRORS[code], "错误码有文案 " + code);
    const inst = mount(); pick(inst, "a.json"); input(inst, "restorePw", "abcdefgh1234");
    await previewOk(inst);
    const svc = UI.createMockBackupService({ scenario });
    inst.service = svc;
    await inst.preview();
    assert.strictEqual(inst.data.diff, null, scenario + " 失败无旧 diff");
    assert.strictEqual(inst.data.error, UI.errorMessage(code), scenario + " 文案");
    assert.notStrictEqual(inst.data.progress && inst.data.progress.state, "success",
      scenario + " 无错误成功提示");
    assert.strictEqual(inst.data.busy, false, scenario + " 解锁可重试");
    assert.strictEqual(inst.data.fileName, "a.json", scenario + " 保留可重试文件");
    assert.strictEqual(svc.writes, 0, scenario + " 模拟零写入");
    const modals = wxCalls.modal.length;
    inst.confirmRestore();
    assert.strictEqual(wxCalls.modal.length, modals, scenario + " 无旧确认可点");
  }
  // UI-03：选择超大文件直接拒绝且不误换文件、无旧确认；取消预览零写入。
  {
    const inst = mount(); pick(inst, "a.json"); input(inst, "restorePw", "abcdefgh1234");
    await previewOk(inst);
    pick(inst, "huge.json", 201 * 1024 * 1024);
    assert.strictEqual(inst.data.fileName, "a.json", "超大文件不误换已选文件");
    assert.strictEqual(inst.data.error, UI.errorMessage("FILE_TOO_LARGE"));
    assert.strictEqual(inst.data.diff, null, "超大文件拒绝后无旧确认");
    await previewOk(inst);
    inst.cancelPreview();
    assert.strictEqual(inst.data.diff, null); assert.strictEqual(inst.data.restorePw, "");
    assert.strictEqual(inst.data.fileName, "a.json", "取消保留文件可重试");
  }
  // ===== R-046-UI-04：选文件异常后旧预览不得重新生效（Codex 派发 562fcd2）=====
  // 选择超限/空结果/非取消失败作废旧预览与进行中预览 A，保留原文件与准确报错；
  // 主动取消保持有效状态；过期选择器回调不得破坏后续 B；勿误伤导出任务。
  const openChooser = inst => { inst.pickFile(); const c = wxCalls.choose; wxCalls.choose = null;
    assert.ok(c, "已调起文件选择器"); return c; };
  const noConfirm = (inst, label) => { const m = wxCalls.modal.length; inst.confirmRestore();
    assert.strictEqual(wxCalls.modal.length, m, label + "：无旧确认可点"); };

  // UI-04 Codex 原复现：a.json + 非空模拟密码 + delay:10 预览 A 未结束，
  // 选择器返回 201MiB（仅模拟 size）；A 成功后报错不得消失、旧 diff 不得回填。
  {
    const inst = mount(UI.createMockBackupService({ delay: 10 }));
    pick(inst, "a.json"); input(inst, "restorePw", "abcdefgh1234");
    const pa = inst.preview();
    assert.strictEqual(inst.data.busy, true, "预览 A 进行中");
    openChooser(inst).success({ tempFiles: [{ name: "huge.json", size: 201 * 1024 * 1024, path: "/tmp/huge.json" }] });
    assert.strictEqual(inst.data.error, UI.errorMessage("FILE_TOO_LARGE"), "UI-04 超限准确报错");
    assert.strictEqual(inst.data.diff, null, "UI-04 超限作废旧预览");
    assert.strictEqual(inst.data.busy, false, "UI-04 超限清除失效忙碌状态");
    assert.strictEqual(inst.data.progress, null, "UI-04 超限清除失效进度");
    assert.strictEqual(inst.data.fileName, "a.json", "UI-04 保留原可重试文件");
    await pa; await tick();
    assert.strictEqual(inst.data.error, UI.errorMessage("FILE_TOO_LARGE"), "UI-04 A 晚到成功不得清错");
    assert.strictEqual(inst.data.diff, null, "UI-04 A 晚到成功不得回填旧 diff");
    assert.notStrictEqual(inst.data.progress && inst.data.progress.state, "success", "UI-04 无错误成功提示");
    assert.strictEqual(inst.data.busy, false);
    noConfirm(inst, "UI-04 超限后");
  }
  // UI-04：空结果（tempFiles 空/缺失）与非取消失败，A 进行中与已有 diff 两种状态。
  for (const [label, fire, message] of [
      ["空结果", c => c.success({ tempFiles: [] }), UI.errorMessage("BAD_FORMAT")],
      ["缺失结果", c => c.success({}), UI.errorMessage("BAD_FORMAT")],
      ["非取消失败", c => c.fail({ errMsg: "chooseMessageFile:fail system error" }), "选择文件失败，请重试"]]) {
    // A 进行中：异常作废 A，A 晚到进度/失败不得清错或回填
    const inst = mount(); pick(inst, "a.json"); input(inst, "restorePw", "abcdefgh1234");
    const a = deferred(); let aProgress = null;
    inst.service = { writes: 0, previewRestore: inp => { aProgress = inp.onProgress; return a.promise; } };
    const pa = inst.preview();
    fire(openChooser(inst));
    assert.strictEqual(inst.data.error, message, "UI-04 " + label + " 准确报错");
    assert.strictEqual(inst.data.diff, null, "UI-04 " + label + " 作废旧预览");
    assert.strictEqual(inst.data.busy, false, "UI-04 " + label + " 清除失效忙碌状态");
    assert.strictEqual(inst.data.progress, null, "UI-04 " + label + " 清除失效进度");
    assert.strictEqual(inst.data.fileName, "a.json", "UI-04 " + label + " 保留原文件");
    aProgress(88, "旧任务进度");
    assert.strictEqual(inst.data.progress, null, "UI-04 " + label + " A 晚到进度不得回填");
    a.reject(UI.makeError("WRONG_PASSWORD")); await pa; await tick();
    assert.strictEqual(inst.data.error, message, "UI-04 " + label + " A 晚到失败不得清错/改错");
    assert.strictEqual(inst.data.diff, null);
    noConfirm(inst, "UI-04 " + label);
    // 已有有效 diff、无进行中任务：异常同样作废 diff 与成功进度
    const inst2 = mount(); pick(inst2, "a.json"); input(inst2, "restorePw", "abcdefgh1234");
    await previewOk(inst2);
    fire(openChooser(inst2));
    assert.strictEqual(inst2.data.error, message, "UI-04 " + label + "（已有 diff）准确报错");
    assert.strictEqual(inst2.data.diff, null, "UI-04 " + label + "（已有 diff）作废旧确认");
    assert.strictEqual(inst2.data.progress, null, "UI-04 " + label + "（已有 diff）清除失效进度");
    assert.strictEqual(inst2.data.fileName, "a.json", "UI-04 " + label + "（已有 diff）保留原文件");
    noConfirm(inst2, "UI-04 " + label + "（已有 diff）");
  }
  // UI-04：A 被异常作废后起 B，A 晚到成功/失败不得回填、报错或解锁 B；
  // B 先完成、A 后成功也不得覆盖 B。
  for (const late of ["success", "fail"]) {
    const inst = mount(); pick(inst, "a.json"); input(inst, "restorePw", "abcdefgh1234");
    const a = deferred(), b = deferred(); let call = 0;
    inst.service = { writes: 0, previewRestore: () => (++call === 1 ? a.promise : b.promise) };
    const pa = inst.preview();
    openChooser(inst).success({ tempFiles: [{ name: "huge.json", size: 201 * 1024 * 1024, path: "/tmp/h" }] });
    assert.strictEqual(inst.data.busy, false, "UI-04 异常后可起新任务 B");
    const pb = inst.preview();
    assert.strictEqual(inst.data.busy, true, "B 进行中");
    if (late === "success") a.resolve(fakeDiff(1)); else a.reject(UI.makeError("WRONG_PASSWORD"));
    await pa; await tick();
    assert.strictEqual(inst.data.busy, true, "UI-04 A 晚到" + late + "不得解锁 B");
    assert.strictEqual(inst.data.diff, null, "UI-04 A 晚到" + late + "不得回填");
    assert.strictEqual(inst.data.error, "", "UI-04 A 晚到" + late + "不得报错/清错");
    b.resolve(fakeDiff(7)); await pb;
    assert.strictEqual(inst.data.diff.added, 7, "B 成功回填");
  }
  {
    const inst = mount(); pick(inst, "a.json"); input(inst, "restorePw", "abcdefgh1234");
    const a = deferred(), b = deferred(); let call = 0;
    inst.service = { writes: 0, previewRestore: () => (++call === 1 ? a.promise : b.promise) };
    const pa = inst.preview();
    openChooser(inst).fail({ errMsg: "chooseMessageFile:fail system error" });
    const pb = inst.preview();
    b.resolve(fakeDiff(7)); await pb; // B 先完成
    a.resolve(fakeDiff(1)); await pa; await tick(); // A 后成功
    assert.strictEqual(inst.data.diff.added, 7, "UI-04 B 先完成、A 后成功不得覆盖 B");
    assert.strictEqual(inst.data.progress.state, "success");
    assert.strictEqual(inst.data.error, "");
  }
  // UI-04：大小边界——恰好 200MiB 可选（换文件作废 A），多 1 字节即超限异常。
  {
    const inst = mount(); pick(inst, "a.json"); input(inst, "restorePw", "abcdefgh1234");
    const a = deferred();
    inst.service = { writes: 0, previewRestore: () => a.promise };
    const pa = inst.preview();
    pick(inst, "exact.json", 200 * 1024 * 1024);
    assert.strictEqual(inst.data.fileName, "exact.json", "UI-04 恰好 200MiB 可选");
    assert.strictEqual(inst.data.error, "");
    assert.strictEqual(inst.data.busy, false, "换文件作废进行中 A");
    a.resolve(fakeDiff(1)); await pa; await tick();
    assert.strictEqual(inst.data.diff, null, "UI-04 恰好 200MiB 换文件后 A 不得回填");
    pick(inst, "over.json", 200 * 1024 * 1024 + 1);
    assert.strictEqual(inst.data.fileName, "exact.json", "UI-04 多 1 字节不误换文件");
    assert.strictEqual(inst.data.error, UI.errorMessage("FILE_TOO_LARGE"), "UI-04 多 1 字节超限报错");
    assert.strictEqual(inst.data.diff, null);
    noConfirm(inst, "UI-04 多 1 字节");
  }
  // UI-04：主动取消选择保持当前有效状态（A 继续、已有 diff 不清）。
  {
    const inst = mount(); pick(inst, "a.json"); input(inst, "restorePw", "abcdefgh1234");
    const a = deferred();
    inst.service = { writes: 0, previewRestore: () => a.promise };
    const pa = inst.preview();
    openChooser(inst).fail({ errMsg: "chooseMessageFile:fail cancel" });
    assert.strictEqual(inst.data.busy, true, "UI-04 取消选择不打断进行中 A");
    assert.strictEqual(inst.data.error, "");
    a.resolve(fakeDiff(3)); await pa;
    assert.ok(inst.data.diff, "UI-04 取消选择后 A 正常回填");
    openChooser(inst).fail({ errMsg: "chooseMessageFile:fail cancel" });
    assert.ok(inst.data.diff, "UI-04 取消选择不清已有有效 diff");
    assert.strictEqual(inst.data.fileName, "a.json");
  }
  // UI-04：过期选择器回调不得破坏新状态——选择器打开后才起的 B，
  // 无论 B 仍在运行还是已先完成，迟到的异常/成功回调一律不生效。
  for (const [label, fire] of [
      ["超限", c => c.success({ tempFiles: [{ name: "huge.json", size: 201 * 1024 * 1024, path: "/tmp/h" }] })],
      ["空结果", c => c.success({ tempFiles: [] })],
      ["非取消失败", c => c.fail({ errMsg: "chooseMessageFile:fail system error" })],
      ["有效文件", c => c.success({ tempFiles: [{ name: "late.json", size: 1024, path: "/tmp/late.json" }] })]]) {
    // B 仍在运行
    const inst = mount(); pick(inst, "a.json"); input(inst, "restorePw", "abcdefgh1234");
    const stale = openChooser(inst);
    const b = deferred();
    inst.service = { writes: 0, previewRestore: () => b.promise };
    const pb = inst.preview();
    fire(stale);
    assert.strictEqual(inst.data.busy, true, "UI-04 过期回调（" + label + "）不得解锁运行中 B");
    assert.strictEqual(inst.data.error, "", "UI-04 过期回调（" + label + "）不得报错");
    assert.strictEqual(inst.data.fileName, "a.json", "UI-04 过期回调（" + label + "）不得换文件");
    assert.strictEqual(inst.data.progress.state, "running", "UI-04 过期回调（" + label + "）不得清 B 进度");
    b.resolve(fakeDiff(7)); await pb;
    assert.strictEqual(inst.data.diff.added, 7, "B 正常完成");
    // B 已先完成
    const inst2 = mount(); pick(inst2, "a.json"); input(inst2, "restorePw", "abcdefgh1234");
    const stale2 = openChooser(inst2);
    await previewOk(inst2, 7);
    fire(stale2);
    assert.strictEqual(inst2.data.diff.added, 7, "UI-04 过期回调（" + label + "）不得作废已完成 B");
    assert.strictEqual(inst2.data.error, "", "UI-04 过期回调（" + label + "）不得在 B 完成后报错");
    assert.strictEqual(inst2.data.fileName, "a.json");
    assert.strictEqual(inst2.data.progress.state, "success");
  }
  // UI-04：旧选择器迟到回调不得破坏新选择器已选文件与后续预览。
  {
    const inst = mount(); pick(inst, "a.json"); input(inst, "restorePw", "abcdefgh1234");
    const stale = openChooser(inst);
    pick(inst, "b.json");
    await previewOk(inst, 5);
    stale.success({ tempFiles: [{ name: "huge.json", size: 201 * 1024 * 1024, path: "/tmp/h" }] });
    assert.strictEqual(inst.data.fileName, "b.json", "UI-04 旧选择器回调不误换文件");
    assert.strictEqual(inst.data.diff.added, 5, "UI-04 旧选择器回调不作废新预览");
    assert.strictEqual(inst.data.error, "");
  }
  // UI-04：勿误伤导出任务——导出进行中选文件异常/有效换文件/改恢复密码，
  // 导出进度与完成回填不受影响；旧预览仍作废、异常报错保留。
  {
    const inst = mount(); pick(inst, "a.json"); input(inst, "restorePw", "abcdefgh1234");
    await previewOk(inst);
    input(inst, "pw", "abcdefgh1234"); input(inst, "pw2", "abcdefgh1234"); inst.toggleAck();
    const exp = deferred(); let expProgress = null;
    inst.service = { writes: 0, exportBackup: inp => { expProgress = inp.onProgress; return exp.promise; },
      previewRestore: async () => fakeDiff(3) };
    const pe = inst.runExport();
    assert.strictEqual(inst.data.busy, true, "导出进行中");
    openChooser(inst).success({ tempFiles: [{ name: "huge.json", size: 201 * 1024 * 1024, path: "/tmp/h" }] });
    assert.strictEqual(inst.data.error, UI.errorMessage("FILE_TOO_LARGE"), "UI-04 导出中异常仍准确报错");
    assert.strictEqual(inst.data.diff, null, "UI-04 导出中异常仍作废旧预览");
    assert.strictEqual(inst.data.busy, true, "UI-04 异常不得解锁导出任务");
    assert.strictEqual(inst.data.progress.state, "running", "UI-04 异常不得清导出进度");
    assert.strictEqual(inst.data.fileName, "a.json", "UI-04 导出中异常保留原文件");
    expProgress(60, "正在加密（模拟）…");
    assert.strictEqual(inst.data.progress.percent, 60, "导出进度回调仍生效");
    exp.resolve({ mock: true, fileName: "xiaotaoguan-backup-mock.json", size: 2048, tempFilePath: "" });
    await pe; await tick();
    assert.strictEqual(inst.data.busy, false, "导出正常结束解锁");
    assert.strictEqual(inst.data.progress.state, "success", "导出成功提示保留");
    assert.strictEqual(inst.data.error, UI.errorMessage("FILE_TOO_LARGE"), "导出成功不得清选文件报错");
    assert.ok(inst.exported, "导出结果已回填");
    // 导出进行中有效换文件 + 改恢复密码，均不打断导出
    input(inst, "pw", "abcdefgh1234"); input(inst, "pw2", "abcdefgh1234");
    const exp2 = deferred();
    inst.service = { writes: 0, exportBackup: () => exp2.promise, previewRestore: async () => fakeDiff(3) };
    const pe2 = inst.runExport();
    pick(inst, "b.json");
    assert.strictEqual(inst.data.fileName, "b.json", "导出中可换恢复文件");
    assert.strictEqual(inst.data.busy, true, "UI-04 有效换文件不得解锁导出任务");
    input(inst, "restorePw", "abcdefgh12345");
    assert.strictEqual(inst.data.busy, true, "UI-04 改恢复密码不得打断导出任务");
    exp2.resolve({ mock: true, fileName: "xiaotaoguan-backup-mock.json", size: 2048, tempFilePath: "" });
    await pe2; await tick();
    assert.strictEqual(inst.data.progress.state, "success", "导出仍正常完成");
    assert.strictEqual(inst.data.busy, false);
  }
  assert.strictEqual(wxCalls.storageWrites, 0, "页面级全程零存储写入");
  for (const code of ["MISSING_VOLUME", "PREVIEW_EXPIRED"])
    assert.ok(UI.errorMessage(code).includes("未") || UI.errorMessage(code).includes("重新预览"), code);
  console.log("r046-backup-ui ok");
})().catch(e => { console.error(e); process.exit(1); });
