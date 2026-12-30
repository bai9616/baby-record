function batchSheet() {
  var rows = [], dupConfirmed = false;
  openSheet("批量补录喂奶",
    '<p class="sheet-note">一行一条：时间 奶量。预览后可勾选、删行、统一奶量；重复/非法行会标出来。</p>' +
    '<div class="field"><label for="batchText">要补的喂奶</label>' +
    '<textarea id="batchText">06:30 120\n09:45 140\n13:10 135</textarea></div>' +
    '<div class="feed-tools"><button type="button" data-batch-addrow>补一行</button>' +
    '<button type="button" data-batch-preview>预览核对</button></div>' +
    '<div data-batch-list></div>',
    function (box) {
      var listBox = box.querySelector("[data-batch-list]");
      function paintList() {
        if (!rows.length) { listBox.innerHTML = ""; return; }
        var sel = rows.filter(function (r) { return r.sel && !r.err; });
        var total = sel.reduce(function (a, r) { return a + r.amt; }, 0);
        listBox.innerHTML = '<div class="count-big">勾选 ' + sel.length + " 条 · " + total + ' ml</div>' +
          rows.map(function (r, i) {
            return '<div class="batch-row"><label class="check-row" style="margin:0">' +
              '<input type="checkbox" data-batch-sel="' + i + '"' + (r.sel ? " checked" : "") +
              (r.err ? " disabled" : "") + "> " + esc(r.time) + " 奶粉 " + r.amt + " ml" +
              (r.err ? ' <span class="err-text">' + r.err + "</span>" : "") +
              (r.dup ? ' <span class="err-text">和已有/同批重复</span>' : "") + "</label>" +
              '<button type="button" class="e-btn del" data-batch-del="' + i + '">删掉</button></div>';
          }).join("") +
          '<div class="field"><label for="batchUniform">统一奶量 ml（勾选行）</label>' +
          '<input id="batchUniform" type="number" placeholder="比如 130"></div>' +
          '<button type="button" class="soft-btn" data-batch-uniform>把勾选行改成统一奶量</button>' +
          '<button type="button" class="primary-btn" data-batch-import>确认导入勾选的 ' + sel.length + " 条</button>";
        listBox.querySelectorAll("[data-batch-sel]").forEach(function (el) {
          el.addEventListener("change", function () {
            rows[+el.getAttribute("data-batch-sel")].sel = el.checked; paintList(); });
        });
        listBox.querySelectorAll("[data-batch-del]").forEach(function (el) {
          el.addEventListener("click", function () {
            rows.splice(+el.getAttribute("data-batch-del"), 1); paintList(); });
        });
        listBox.querySelector("[data-batch-uniform]").addEventListener("click", function () {
          var uEl = document.getElementById("batchUniform");
          var ca = checkAmount(uEl); if (!ca.ok) return;
          rows.forEach(function (r) { if (r.sel && !r.err) r.amt = ca.value; });
          paintList(); showToast("勾选行已统一为 " + ca.value + " ml");
        });
        listBox.querySelector("[data-batch-import]").addEventListener("click", function () {
          if (!guardWrite()) return;
          var chosen = rows.filter(function (r) { return r.sel && !r.err; });
          if (!chosen.length) { showToast("先勾选要导入的行"); return; }
          if (chosen.some(function (r) { return r.dup; }) && !dupConfirmed) {
            dupConfirmed = true; clearSubmitGuard();
            showToast("有重复行，再点一次确认导入"); return;
          }
          var recs = chosen.map(function (r) {
            return addRecord({ type: "feed", date: recDateStr(), time: r.time, amount: r.amt, kind: "奶粉" });
          });
          var total2 = chosen.reduce(function (a, r) { return a + r.amt; }, 0);
          closeSheet(false);
          commitAdd(recs, "已导入 " + recs.length + " 条喂奶，共 " + total2 + " ml");
        });
      }
      box.querySelector("[data-batch-addrow]").addEventListener("click", function () {
        var ta = document.getElementById("batchText");
        ta.value += (ta.value.endsWith("\n") || !ta.value ? "" : "\n") + "16:00 130";
        ta.focus();
      });
      box.querySelector("[data-batch-preview]").addEventListener("click", function () {
        dupConfirmed = false; rows = [];
        var seen = {};
        document.getElementById("batchText").value.split(/\n/).forEach(function (line) {
          line = line.trim(); if (!line) return;
          var m = line.match(/(\d{1,2}:\d{2})\D*(-?\d+)?/);
          if (!m) { rows.push({ time: line, amt: 0, sel: false, err: "没认出来" }); return; }
          var time = m[1], amt = m[2] ? parseInt(m[2], 10) : null;
          var err = "";
          if (!validTimeStr(time)) err = "时间非法";
          else if (amt == null) err = "缺奶量";
          else if (amt <= 0) err = "奶量要大于 0";
          else if (recDateStr() === TODAY && padTime(time) > NOW_TIME) err = "未来时间";
          var key = padTime(time) + "/" + amt;
          var dup = !!seen[key] || DB.records.some(function (r) {
            return r.scope === state.sharedMode && r.type === "feed" &&
              r.date === recDateStr() && r.time === padTime(time) && feedMl(r) === amt; });
          seen[key] = 1;
          rows.push({ time: validTimeStr(time) ? padTime(time) : time, amt: amt || 0,
            sel: !err, err: err, dup: dup && !err });
        });
        if (!rows.length) { showToast("没认出来，按「06:30 120」这样一行一条"); return; }
        paintList();
      });
    });
}
