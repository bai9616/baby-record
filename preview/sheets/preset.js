function presetSheet() {
  openSheet("改预设奶量",
    '<p class="sheet-note">记录页五个快捷奶量，改成陶陶常喝的数；填负数/0/空会拦下。</p>' +
    '<div class="preset-grid">' + state.presets.map(function (p, i) {
      return '<input type="number" inputmode="numeric" data-preset="' + i +
        '" value="' + p + '" aria-label="预设奶量 ' + (i + 1) + '">';
    }).join("") + "</div>" +
    '<button type="button" class="primary-btn" data-preset-save>保存预设</button>' +
    '<button type="button" class="soft-btn" data-preset-reset>重置为默认 130/60/90/120/150</button>',
    function (box) {
      box.querySelector("[data-preset-save]").addEventListener("click", function () {
        var vals = [], bad = null;
        box.querySelectorAll("[data-preset]").forEach(function (input) {
          var ca = checkAmount(input);
          if (!ca.ok) bad = input; else vals.push(ca.value);
        });
        if (bad) return;
        state.presets = vals; closeSheet(false); render();
        showToast("预设已改，快捷按钮跟着变了");
      });
      box.querySelector("[data-preset-reset]").addEventListener("click", function () {
        state.presets = [130, 60, 90, 120, 150]; closeSheet(false); render();
        showToast("预设已重置为默认");
      });
    });
}
