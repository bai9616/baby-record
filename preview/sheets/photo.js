function photoSheet() {
  var restored = !!state.photoDrafts;
  if (!state.photoDrafts) {
    state.photoDrafts = { src: "相册", drafts: [
      { thumb: 0, date: TODAY, note: "第1张", priv: false, fail: false },
      { thumb: 1, date: "2026-12-27", note: "第2张", priv: false, fail: true },
      { thumb: 2, date: "2026-12-25", note: "第3张", priv: true, fail: false }] };
  }
  var drafts = state.photoDrafts.drafts;
  openSheet("加照片",
    segHTML("photoSrc", ["相册", "聊天", "文件"], state.photoDrafts.src) +
    '<p class="sheet-note">' + (restored
      ? "草稿已恢复（上次关掉时保留的），改完保存或放弃草稿。"
      : "选了 3 张（示意），逐张改日期/说明，可删；标失败的可重试。") +
    "关闭这页草稿会保留，重开接着改；保存后草稿清除。文件来源能带拍摄日。</p>" +
    '<div data-photo-drafts></div>' +
    '<button type="button" class="primary-btn" data-photo-save>全部加到所选日期</button>' +
    '<button type="button" class="soft-btn" data-sheet-close>先收起（草稿保留）</button>' +
    '<button type="button" class="danger-btn" data-photo-abandon>放弃草稿</button>',       function (box) {
      function paint() {
        box.querySelector("[data-photo-drafts]").innerHTML = drafts.map(function (d, i) {
          var c = PHOTO_COLORS[d.thumb % PHOTO_COLORS.length];
          return '<div class="draft-row"><span class="draft-thumb" style="background:' + c[0] +
            '"></span><span class="draft-main">' +
            '<label>日期 <input type="date" data-draft-date="' + i + '" value="' + d.date + '"></label>' +
            '<label>说明 <input type="text" data-draft-note="' + i + '" value="' + esc(d.note) + '"></label>' +
            '<label class="check-row" style="margin:0"><input type="checkbox" data-draft-priv="' + i + '"' +
            (d.priv ? " checked" : "") + '> 只自己看</label>' +
            (d.fail ? '<span class="err-text">上传失败</span> ' +
              '<button type="button" class="e-btn" data-draft-retry="' + i + '">重试</button>' : "") +
            '</span><button type="button" class="e-btn del" data-draft-del="' + i + '">删掉</button></div>';
        }).join("") || '<p class="sheet-note">草稿都删了，取消或重新选。</p>';
        box.querySelectorAll("[data-draft-date]").forEach(function (el) {
          el.addEventListener("change", function () { drafts[+el.getAttribute("data-draft-date")].date = el.value; });
        });
        box.querySelectorAll("[data-draft-note]").forEach(function (el) {
          el.addEventListener("input", function () { drafts[+el.getAttribute("data-draft-note")].note = el.value; });
        });
        box.querySelectorAll("[data-draft-priv]").forEach(function (el) {
          el.addEventListener("change", function () { drafts[+el.getAttribute("data-draft-priv")].priv = el.checked; });
        });
        box.querySelectorAll("[data-draft-del]").forEach(function (el) {
          el.addEventListener("click", function () {
            drafts.splice(+el.getAttribute("data-draft-del"), 1); paint(); });
        });
        box.querySelectorAll("[data-draft-retry]").forEach(function (el) {
          el.addEventListener("click", function () {
            drafts[+el.getAttribute("data-draft-retry")].fail = false;
            paint(); showToast("重试成功，这张能加了");
          });
        });
      }
      paint();
      box.querySelectorAll('[data-seg="photoSrc"]').forEach(function (el) {
        el.addEventListener("click", function () {
          if (state.photoDrafts) state.photoDrafts.src = el.getAttribute("data-val");
        });
      });
      box.querySelector("[data-photo-abandon]").addEventListener("click", function () {
        state.photoDrafts = null; closeSheet(false);
        showToast("照片草稿已放弃，没保存");
      });
      box.querySelector("[data-photo-save]").addEventListener("click", function () {
        if (!guardWrite()) return;
        if (!drafts.length) { showToast("没有要加的照片了"); return; }
        for (var i = 0; i < drafts.length; i++) {
          if (!validDateStr(drafts[i].date) || drafts[i].date > TODAY) {
            showToast("第 " + (i + 1) + " 张日期不对（不能是未来），改一下再保存"); return;
          }
        }
        var added = drafts.map(function (d) {
          var ph = { id: "ph" + (++DB.seq), date: d.date, thumb: d.thumb,
            private: d.priv, note: d.note, source: segVal("photoSrc"), seq: DB.seq,
            scope: state.sharedMode, owner: state.account, author: state.role,
            pending: !d.priv && state.sharedMode === "family" && state.loggedIn &&
              state.shareRange !== "停止共享" };
          DB.photos.push(ph); return ph;
        });
        state.photoDrafts = null;
        closeSheet(false); refreshData();
        showUndo("已加 " + added.length + " 张照片到各自日期（" + segVal("photoSrc") + "来源）", function () {
          var ids = added.map(function (p) { return p.id; });
          DB.photos = DB.photos.filter(function (x) { return ids.indexOf(x.id) === -1; });
          refreshData();
        });
      });
    });
}
