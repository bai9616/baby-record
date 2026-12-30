function breastSaveSheet() {
  var b = state.breast || { leftSec: 0, rightSec: 0 };
  var netMin = Math.round((b.leftSec + b.rightSec) / 60);
  openSheet("保存这次喂奶（结束待保存）",
    '<p class="sheet-note">亲喂左 ' + Math.round(b.leftSec / 60) + " 分 + 右 " +
    Math.round(b.rightSec / 60) + " 分 = 净 " + netMin + " 分钟（暂停不计）。" +
    "亲喂后补瓶喂就填下面，合成同一条；单记的奶粉另记一条，摄入只算瓶喂/奶粉。</p>" +
    fieldHTML("亲喂后瓶喂 ml（不补就填 0）", "bfBottle",
      b.bottleDraft !== undefined ? b.bottleDraft : "60", "number") +
    fieldHTML("时间", "bfWhen", b.whenDraft || "现在 · " + NOW_TIME) +
    '<p class="sheet-note">关掉这页待保存还在，重开亲喂直接回到这里，瓶喂量不丢。</p>' +
    '<button type="button" class="primary-btn" data-bf-save>保存这一条（亲喂+瓶喂）</button>' +
    '<button type="button" class="soft-btn" data-bf-back>返回继续计时</button>' +
    '<button type="button" class="danger-btn" data-bf-drop>放弃，不保存</button>',
    function (box) {
      ["bfBottle", "bfWhen"].forEach(function (id) {
        document.getElementById(id).addEventListener("input", function () {
          if (id === "bfBottle") b.bottleDraft = this.value;
          else b.whenDraft = this.value;
        });
      });
      box.querySelector("[data-bf-back]").addEventListener("click", function () {
        b.phase = "计时中"; breastSheet();
      });
      box.querySelector("[data-bf-drop]").addEventListener("click", function () {
        state.breast = null; closeSheet(false); showToast("已放弃，没保存");
      });
      box.querySelector("[data-bf-save]").addEventListener("click", function () {
        if (!guardWrite()) return;
        var ca = checkAmount(document.getElementById("bfBottle"), { allowZero: true });
        if (!ca.ok) return;
        if (netMin <= 0 && !(ca.value > 0)) {
          markInvalid(document.getElementById("bfBottle"),
            "亲喂 0 分钟又没瓶喂，不记空条；返回计时或填瓶喂量"); return;
        }
        var cw = checkWhen(document.getElementById("bfWhen")); if (!cw.ok) return;
        var items = [{ method: "direct", leftMs: b.leftSec * 1000, rightMs: b.rightSec * 1000 }];
        if (ca.value > 0) items.push({ method: "bottle", ml: ca.value });
        var rec = addRecord({ type: "feed", date: cw.when.date, time: cw.when.time,
          kind: ca.value > 0 ? "混合" : "亲喂", amount: ca.value, minutes: netMin, items: items });
        state.lastRecipe = "亲喂净" + netMin + "分" + (ca.value ? "+瓶喂" + ca.value + "ml" : "");
        state.lastRecipeMl = ca.value; state.lastRecipeMin = netMin;
        state.lastRecipeItems = items;
        state.breast = null; closeSheet(false);
        state.page = "record"; state.sub = null; state.version = "redesign";
        commitAdd([rec], "已记亲喂净 " + netMin + " 分钟" +
          (ca.value ? " + 瓶喂 " + ca.value + " ml（摄入 +" + ca.value + "）" : ""));
      });
    });
}
