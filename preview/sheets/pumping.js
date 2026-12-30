function pumpingSheet() {
  openSheet("记吸奶",
    '<p class="sheet-note">吸奶只自己看，不算进陶陶的奶量，也不进家庭记录。左右分别记。</p>' +
    fieldHTML("左边 ml", "pumpLeft", "50", "number") +
    fieldHTML("右边 ml", "pumpRight", "70", "number") +
    fieldHTML("用了几分钟", "pumpMin", "15", "number") +
    fieldHTML("时间", "pumpTime", "现在 · " + NOW_TIME) +
    '<div class="count-big" data-pump-total>共 120 ml</div>' +
    '<button type="button" class="primary-btn" data-pump-save>保存吸奶</button>' +
    '<button type="button" class="soft-btn" data-pump-list>看吸奶记录（只自己）</button>',
    function (box) {
      function total() {
        var l = parseInt(document.getElementById("pumpLeft").value, 10) || 0;
        var r = parseInt(document.getElementById("pumpRight").value, 10) || 0;
        box.querySelector("[data-pump-total]").textContent = "共 " + (l + r) + " ml";
      }
      ["pumpLeft", "pumpRight"].forEach(function (id) {
        document.getElementById(id).addEventListener("input", total);
      });
      box.querySelector("[data-pump-list]").addEventListener("click", pumpingListSheet);
      box.querySelector("[data-pump-save]").addEventListener("click", function () {
        var lEl = document.getElementById("pumpLeft"), rEl = document.getElementById("pumpRight");
        var cl = checkAmount(lEl, { allowZero: true }); if (!cl.ok) return;
        var cr = checkAmount(rEl, { allowZero: true }); if (!cr.ok) return;
        if ((cl.value || 0) + (cr.value || 0) === 0) { markInvalid(lEl, "左右都是 0 就不记了"); return; }
        var cm = checkPositive(document.getElementById("pumpMin"), "时长", true); if (!cm.ok) return;
        var cw = checkWhen(document.getElementById("pumpTime")); if (!cw.ok) return;
        var item = { id: "pump" + (++DB.seq), date: cw.when.date, time: cw.when.time,
          left: cl.value || 0, right: cr.value || 0,
          minutes: parseInt(cm.value, 10) || 0, seq: DB.seq };
        state.pumping.push(item);
        closeSheet(false); render();
        showUndo("已记吸奶 左" + item.left + "+右" + item.right + "=" +
          (item.left + item.right) + " ml（只自己看，不计奶量）", function () {
          state.pumping = state.pumping.filter(function (x) { return x.id !== item.id; });
          render();
        });
      });
    });
}
