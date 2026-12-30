function feedConfirmSheet(amount) {
  var ref = weekStats(state.sharedMode);
  openSheet("记喂奶",
    fieldHTML("奶量 ml（可改成自定义）", "feedAmount", amount, "number") +
    '<label class="check-row"><input type="checkbox" id="feedUnknown"> 奶量未知（只记次数，不计入总量）</label>' +
    segHTML("feedKind", ["奶粉", "母乳", "混合"], "奶粉") +
    fieldHTML("时间", "feedTime", "现在 · " + NOW_TIME) +
    '<div class="ref-line"><span>近7天参考：平均每天 ' + Math.round(ref.feedTotal / 7) +
    ' ml，每次约 ' + (ref.feedCount ? Math.round(ref.feedTotal / ref.feedCount) : 0) + ' ml</span>' +
    '<button type="button" data-open-preset>改预设</button></div>' +
    '<button type="button" class="primary-btn" data-feed-confirm' + roAttr() + '>确认记下</button>',
    function (box) {
      box.querySelector("[data-open-preset]").addEventListener("click", presetSheet);
      box.querySelector("[data-feed-confirm]").addEventListener("click", function () {
        if (!guardWrite()) return;
        var unknown = document.getElementById("feedUnknown").checked;
        var ca = checkAmount(document.getElementById("feedAmount"), { allowEmpty: unknown });
        if (!ca.ok) return;
        var cw = checkWhen(document.getElementById("feedTime")); if (!cw.ok) return;
        var rec = addRecord({ type: "feed", date: cw.when.date, time: cw.when.time,
          amount: unknown ? null : ca.value, kind: segVal("feedKind") || "奶粉" });
        closeSheet(false);
        commitAdd([rec], "已记喂奶 " + (unknown ? "量未知" : ca.value + " ml"));
      });
    });
}
