// R-046 第一阶段：数据备份与恢复管理界面（模拟接口）。
// 正式恢复按钮未接 Codex 核心：确认恢复只提示未接入，零写入；不读改生产数据。
// R-046-UI-01/02 整改：旧预览确认随改密/换文件/隐藏/重新预览/失败即作废；
// 异步任务以递增 taskId 隔离，取消/隐藏/卸载后旧任务不得回填或解除新任务锁。
// R-046-UI-04 整改：选文件超限/空结果/非取消失败同样作废旧预览与进行中预览，
// 晚到回调不得清错/回填/解锁后续任务；过期选择器回调不破坏新状态；不误伤导出。
const UI = require("../../utils/backupUi.js");

Page({
  data: {
    mockNote: "第一阶段界面联调中：以下为模拟流程，不会读取或写入你的真实记录。",
    pw: "", pw2: "", acked: false, strength: "",
    restorePw: "", fileName: "", fileSize: "",
    diff: null, progress: null, error: "", busy: false
  },
  onLoad() {if(require('../../utils/onboarding').secondary())return;
    if (wx.getAccountInfoSync?.()?.miniProgram?.envVersion !== "develop") {
      wx.reLaunch({url:"/pages/journey/journey"}); return;
    }
    this.service = UI.createMockBackupService();
    this.progressCtl = UI.createProgress();
    this.pickedFile = null;
    this.taskSeq = 0;      // 递增任务标识，永不复用
    this.activeTaskId = 0; // 当前有效任务；0 表示无
    this.activeTaskKind = null; // 'preview' | 'export'：选文件异常只作废预览，不误伤导出
    this.progressKind = null;   // 当前进度归属，失效进度只清预览的
    this.chooserSeq = 0;   // 选择器代次：旧选择器迟到回调一律不生效
  },
  // 作废当前异步任务：旧 Promise 的进度/成功/失败/结束回调全部失效。
  invalidateTask() {
    this.taskSeq = (this.taskSeq || 0) + 1;
    this.activeTaskId = 0;
    this.activeTaskKind = null;
    if (this.progressCtl) this.progressCtl.reset();
  },
  // 只作废预览任务（导出进行中不受选文件/改恢复密码影响）。返回导出是否进行中。
  invalidatePreview() {
    if (this.activeTaskKind === "preview" && this.activeTaskId !== 0) this.invalidateTask();
    return this.activeTaskKind === "export" && this.activeTaskId !== 0;
  },
  // 选文件异常（超限/空结果/非取消失败）：作废旧预览与进行中预览、清失效进度
  // 与确认状态，保留原可重试文件和准确报错；导出进行中只作废预览、不动其进度与锁。
  pickAnomaly(message) {
    const exportBusy = this.invalidatePreview();
    const patch = { error: message, diff: null };
    if (!exportBusy) {
      patch.busy = false;
      if (this.progressKind !== "export") { patch.progress = null; this.progressKind = null; }
    }
    this.setData(patch);
  },
  isCurrent(taskId) { return taskId !== 0 && this.activeTaskId === taskId; },
  onHide() {
    // 清密码与强度提示、作废旧预览确认与进行中任务；保留所选文件供重试。
    this.invalidateTask(); this.progressKind = null;
    this.setData({ pw: "", pw2: "", restorePw: "", strength: "",
      diff: null, progress: null, busy: false });
  },
  onUnload() {
    this.invalidateTask(); this.progressKind = null;
    this.setData({ pw: "", pw2: "", restorePw: "", strength: "",
      diff: null, progress: null, busy: false });
  },
  onInput(e) {
    const k = e.currentTarget.dataset.k, v = e.detail.value;
    const patch = { [k]: v, error: "" };
    if (k === "pw") patch.strength = v ? "强度：" + UI.passwordStrength(v).label : "";
    if (k === "restorePw") {
      // 改恢复密码即作废旧预览确认；预览进行中改密则旧任务一并作废。
      patch.diff = null;
      if (this.data.busy && this.activeTaskKind === "preview") {
        this.invalidateTask();
        patch.progress = null; patch.busy = false; this.progressKind = null;
      }
    }
    this.setData(patch);
  },
  toggleAck() { this.setData({ acked: !this.data.acked, error: "" }); },
  showProgress(snap) { this.setData({ progress: snap, busy: snap.busy }); },
  fail(e, taskId) {
    if (taskId != null && !this.isCurrent(taskId)) return; // 旧任务失败不报错、不解锁
    this.activeTaskId = 0; this.activeTaskKind = null;
    // 失败保留可重试文件与输入，但旧预览确认作废，不得与错误并存。
    this.showProgress(this.progressCtl.finish(e && e.code === "CANCELLED" ? "cancelled" : "failed",
      UI.errorMessage(e && e.code)));
    this.setData({ error: UI.errorMessage(e && e.code), diff: null });
  },
  async runExport() {
    if (this.data.busy) return;
    const v = UI.validatePassword(this.data.pw, this.data.pw2, this.data.acked);
    if (!v.ok) { this.setData({ error: UI.errorMessage(v.errors[0]) }); return; }
    const taskId = ++this.taskSeq; this.activeTaskId = taskId;
    this.activeTaskKind = "export"; this.progressKind = "export";
    try {
      this.showProgress(this.progressCtl.start("正在生成备份（模拟）…"));
      const out = await this.service.exportBackup({ password: this.data.pw, confirm: this.data.pw2,
        acked: this.data.acked,
        onProgress: (p, m) => { if (this.isCurrent(taskId)) this.showProgress(this.progressCtl.update(p, m)); } });
      if (!this.isCurrent(taskId)) return; // 已取消/隐藏/卸载：不回填
      this.activeTaskId = 0; this.activeTaskKind = null;
      this.exported = out;
      this.showProgress(this.progressCtl.finish("success",
        "模拟备份已生成：" + out.fileName + "（" + UI.formatBytes(out.size) + "）"));
      this.setData({ pw: "", pw2: "", strength: "" });
    } catch (e) { this.fail(e, taskId); }
  },
  saveExported() {
    if (this.data.busy) return;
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
    if (typeof wx.chooseMessageFile !== "function") {
      this.pickAnomaly("当前微信版本不支持从聊天选择文件，请升级微信后重试"); return;
    }
    // 记录选择器代次与打开时的任务序号：打开后新起的任务（B/导出）使本回调过期，
    // 迟到的异常/成功回调不得作废、解锁或换掉新状态；打开时已在跑的预览 A 则
    // 仍须被异常作废。回调只消费一次，重复回调不生效。
    const seq = ++this.chooserSeq;
    const taskSeqAtOpen = this.taskSeq;
    const fresh = () => {
      if (seq !== this.chooserSeq) return false;
      this.chooserSeq++; // 消费本代次
      return this.taskSeq === taskSeqAtOpen;
    };
    wx.chooseMessageFile({
      count: 1, type: "file", extension: ["json", "txt"],
      success: res => {
        if (!fresh()) return; // 过期选择器回调：不破坏新状态
        const f = res.tempFiles && res.tempFiles[0];
        if (!f) { this.pickAnomaly(UI.errorMessage("BAD_FORMAT")); return; }
        if (typeof f.size === "number" && f.size > 200 * 1024 * 1024) {
          // 超大文件不误换已选文件；旧预览与进行中预览一并作废。
          this.pickAnomaly(UI.errorMessage("FILE_TOO_LARGE")); return;
        }
        // 换文件作废旧预览与进行中预览（选择器打开期间可能已起预览）；
        // 导出进行中不误伤其进度与锁。
        const exportBusy = this.invalidatePreview();
        this.pickedFile = { name: f.name || "备份文件", size: f.size, path: f.path };
        const patch = { fileName: this.pickedFile.name, fileSize: UI.formatBytes(f.size),
          diff: null, error: "" };
        if (!exportBusy) { patch.progress = null; patch.busy = false; this.progressKind = null; }
        this.setData(patch);
      },
      fail: err => {
        if (!fresh()) return; // 过期选择器回调：不破坏新状态
        // 用户取消选择不算失败、不误换文件、不清已有有效状态。
        if (err && /cancel/i.test(err.errMsg || "")) return;
        this.pickAnomaly("选择文件失败，请重试");
      }
    });
  },
  async preview() {
    if (this.data.busy) return; // 连续点击只起一个任务
    if (!this.pickedFile) { this.setData({ error: "请先选择备份文件" }); return; }
    const taskId = ++this.taskSeq; this.activeTaskId = taskId;
    this.activeTaskKind = "preview"; this.progressKind = "preview";
    const file = this.pickedFile, password = this.data.restorePw;
    // 重新预览开始即作废旧确认，旧结果区不得在新任务期间保留。
    this.setData({ diff: null, error: "" });
    try {
      this.showProgress(this.progressCtl.start("正在比对差异（模拟）…"));
      const diff = await this.service.previewRestore({ file, password,
        onProgress: (p, m) => { if (this.isCurrent(taskId)) this.showProgress(this.progressCtl.update(p, m)); } });
      if (!this.isCurrent(taskId)) return; // 已取消/换文件/隐藏/卸载：不回填、不解锁新任务
      this.activeTaskId = 0; this.activeTaskKind = null;
      this.showProgress(this.progressCtl.finish("success", "差异预览完成（模拟数据）"));
      this.setData({ diff, error: "" });
    } catch (e) { this.fail(e, taskId); }
  },
  cancelPreview() {
    // 取消不产生任何写入：作废任务与预览、清密码，保留所选文件供重试。
    // 旧 Promise 之后成功/失败均被 taskId 隔离，不得回填或解除新任务锁。
    this.invalidateTask(); this.progressKind = null;
    this.setData({ diff: null, restorePw: "", progress: null, busy: false, error: "" });
  },
  confirmRestore() {
    if (!this.data.diff) {
      // 旧预览已作废（改密/换文件/隐藏/失败/取消后）不可确认，须重新预览。
      this.setData({ error: "差异预览已失效，请重新预览后再确认" }); return;
    }
    // 本阶段不接正式恢复：二次确认后也只提示未接入，零写入。
    wx.showModal({
      title: "确认恢复？",
      content: "正式恢复待 Codex 核心接入，本阶段确认也不会写入任何数据。你的现有记录不会被修改。",
      confirmText: "知道了", showCancel: false
    });
  }
});
