function feedbackSheet() {
  var pageName = NAV[state.sub || state.page] || "记录";
  openSheet("向开发者反馈",
    '<p class="sheet-note">写下哪里不好用，复制后发给开发者就行。</p>' +
    '<div class="field"><label for="fbText">想说的话</label>' +
    '<textarea id="fbText" placeholder="比如：半夜喂奶时按钮太小……"></textarea></div>' +
    '<p class="sheet-note">复制时会带上：当前页面「' + pageName + '」· 预览版 · 虚构数据</p>' +
    '<button type="button" class="primary-btn" data-fb-copy>复制反馈</button>',
    function (box) {
      box.querySelector("[data-fb-copy]").addEventListener("click", function () {
        var t = document.getElementById("fbText").value.trim() || "（没写内容）";
        copyText("【小陶罐反馈】" + t + "\n页面：" + pageName + " · 预览版", "反馈已复制，发给开发者就行");
        closeSheet(false);
      });
    });
}
