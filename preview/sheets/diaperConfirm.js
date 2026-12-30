function diaperConfirmSheet(label) {
  openSheet("记尿布",
    '<div class="big-amount" style="font-size:36px">' + label + "</div>" +
    segHTML("diaperKind", ["尿湿", "便便", "混合"], label) +
    fieldHTML("时间", "diaperTime", "现在 · " + NOW_TIME) +
    '<button type="button" class="primary-btn" data-diaper-confirm' + roAttr() + '>确认记下</button>',
    function (box) {
      box.querySelector("[data-diaper-confirm]").addEventListener("click", function () {
        if (!guardWrite()) return;
        var cw = checkWhen(document.getElementById("diaperTime")); if (!cw.ok) return;
        var rec = addRecord({ type: "diaper", date: cw.when.date, time: cw.when.time,
          kind: segVal("diaperKind") || label });
        closeSheet(false);
        commitAdd([rec], "已记尿布 · " + rec.kind);
      });
    });
}
