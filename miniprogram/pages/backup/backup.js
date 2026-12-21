// R-046 第一阶段：数据备份与恢复管理界面（模拟接口）。
// 正式恢复按钮未接 Codex 核心：确认恢复只提示未接入，零写入；不读改生产数据。
const UI = require("../../utils/backupUi.js");

Page({
  data: {
    mockNote: "第一阶段界面联调中：以下为模拟流程，不会读取或写入你的真实记录。",
    pw: "", pw2: "", acked: false, strength: "",
    restorePw: "", fileName: "", fileSize: "",
    diff: null, progress: null, error: "", busy: false
  },
  onLoad() {
    this.service = UI.createMockBackupService();
    this.progressCtl = UI.createProgress();
    this.pickedFile = null;
  },
  onHide() { this.setData({ pw: "", pw2: "", restorePw: "" }); },
  onInput(e) {
    const k = e.currentTarget.dataset.k, v = e.detail.value;
    const patch = { [k]: v, error: "" };
    if (k === "pw") patch.strength = v ? "强度：" + UI.passwordStrength(v).label : "";
    this.setData(patch);
  },
  toggleAck() { this.setData({ acked: !this.data.acked, error: "" }); },
  showProgress(snap) { this.setData({ progress: snap, busy: snap.busy }); },
  fail(e) {
    // 失败保留全部输入（密码/文件/预览），只呈现异常原因。
    this.showProgress(this.progressCtl.finish(e && e.code === "CANCELLED" ? "cancelled" : "failed",
      UI.errorMessage(e && e.code)));
    this.setData({ error: UI.errorMessage(e && e.code) });
  },
  async runExport() {
    if (this.progressCtl.busy) return;
    const v = UI.validatePassword(this.data.pw, this.data.pw2, this.data.acked);
    if (!v.ok) { this.setData({ error: UI.errorMessage(v.errors[0]) }); return; }
    try {
      this.showProgress(this.progressCtl.start("正在生成备份（模拟）…"));
      const out = await this.service.exportBackup({ password: this.data.pw, confirm: this.data.pw2,
        acked: this.data.acked, onProgress: (p, m) => this.showProgress(this.progressCtl.update(p, m)) });
      this.exported = out;
      this.showProgress(this.progressCtl.finish("success",
        "模拟备份已生成：" + out.fileName + "（" + UI.formatBytes(out.size) + "）"));
      this.setData({ pw: "", pw2: "", strength: "" });
    } catch (e) { this.fail(e); }
  },
  saveExported() {
    if (this.progressCtl.busy) return;
    if (!this.exported) { this.setData({ error: "请先生成备份" }); return; }
    // 真机保存/转发走 wx.shareFileMessage（需真实临时文件路径，Codex 核心产出后接入）；
    // 模拟阶段无真实文件，明确提示，不假装已保存。
    if (this.exported.tempFilePath && typeof wx.shareFileMessage === "function") {
      wx.shareFileMessage({ filePath: this.exported.tempFilePath, fileName: this.exported.fileName,
        fail: () => this.setData({ error: "转发失败，备份文件仍在本机，可重试" }) });
    } else {
      wx.showModal({ title: "模拟阶段", content: "模拟备份没有真实文件。正式版将通过微信转发/保存备份文件，待 Codex 核心接入。",
        showCancel: false });
    }
  },
  pickFile() {
    if (this.progressCtl.busy) return;
    if (typeof wx.chooseMessageFile !== "function") {
      this.setData({ error: "当前微信版本不支持从聊天选择文件，请升级微信后重试" }); return;
    }
    wx.chooseMessageFile({
      count: 1, type: "file", extension: ["json", "txt"],
      success: res => {
        const f = res.tempFiles && res.tempFiles[0];
        if (!f) { this.setData({ error: UI.errorMessage("BAD_FORMAT") }); return; }
        if (typeof f.size === "number" && f.size > 200 * 1024 * 1024) {
          this.setData({ error: UI.errorMessage("FILE_TOO_LARGE") }); return;
        }
        this.pickedFile = { name: f.name || "备份文件", size: f.size, path: f.path };
        this.setData({ fileName: this.pickedFile.name, fileSize: UI.formatBytes(f.size),
          diff: null, error: "" });
      },
      fail: err => {
        // 用户取消选择不算失败、不清已有状态。
        if (err && /cancel/i.test(err.errMsg || "")) return;
        this.setData({ error: "选择文件失败，请重试" });
      }
    });
  },
  async preview() {
    if (this.progressCtl.busy) return;
    if (!this.pickedFile) { this.setData({ error: "请先选择备份文件" }); return; }
    try {
      this.showProgress(this.progressCtl.start("正在比对差异（模拟）…"));
      const diff = await this.service.previewRestore({ file: this.pickedFile,
        password: this.data.restorePw,
        onProgress: (p, m) => this.showProgress(this.progressCtl.update(p, m)) });
      this.showProgress(this.progressCtl.finish("success", "差异预览完成（模拟数据）"));
      this.setData({ diff, error: "" });
    } catch (e) { this.fail(e); }
  },
  cancelPreview() {
    // 取消不产生任何写入：清预览与密码，保留所选文件信息供重试。
    this.progressCtl.reset();
    this.setData({ diff: null, restorePw: "", progress: null, busy: false, error: "" });
  },
  confirmRestore() {
    // 本阶段不接正式恢复：二次确认后也只提示未接入，零写入。
    wx.showModal({
      title: "确认恢复？",
      content: "正式恢复待 Codex 核心接入，本阶段确认也不会写入任何数据。你的现有记录不会被修改。",
      confirmText: "知道了", showCancel: false
    });
  }
});
