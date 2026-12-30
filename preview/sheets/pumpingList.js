function pumpingListSheet() {
  var list = state.pumping.slice().sort(function (a, b) {
    return (b.date + b.time).localeCompare(a.date + a.time) || b.seq - a.seq; });
  openSheet("吸奶记录（只自己看）",
    (list.length ? '<div class="cell-list">' + list.map(function (p) {
      return cellPill(p.date + " " + p.time,
        "左 " + p.left + " + 右 " + p.right + " = " + (p.left + p.right) + " ml" +
        (p.minutes ? " · " + p.minutes + " 分钟" : ""), "个人", "pill-plain");
    }).join("") + "</div>"
      : '<p class="sheet-note">还没记过吸奶。</p>') +
    '<button type="button" class="primary-btn" data-pump-add>记一次吸奶</button>',
    function (box) {
      box.querySelector("[data-pump-add]").addEventListener("click", pumpingSheet);
    });
}
