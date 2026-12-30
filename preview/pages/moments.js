function photoTile(bg, hill, sun, cap) {
  return '<button type="button" class="photo-tile" data-action="看大图">' +
    '<svg viewBox="0 0 200 200" preserveAspectRatio="xMidYMid slice" aria-hidden="true">' +
    '<rect width="200" height="200" fill="' + bg + '"/>' +
    '<circle cx="152" cy="46" r="22" fill="' + sun + '"/>' +
    '<path d="M0 148c40-30 84-36 124-18 30 13 56 10 76-4v74H0Z" fill="' + hill + '"/>' +
    '<g stroke="#8a6a4a" stroke-width="4" stroke-linecap="round" fill="none">' +
    '<path d="M100 172v-42"/><path d="M100 138c0-19 13-30 33-31-1 20-13 31-33 31Z" fill="#a8bf9a"/>' +
    '<path d="M100 126c0-16-11-26-27-27 1 17 11 26 27 27Z" fill="#bccfae"/></g>' +
    '<path d="M72 172h56l4 16c1 4-3 7-7 7H75c-4 0-8-3-7-7Z" fill="#a44230"/></svg>' +
    '<span class="photo-cap">' + cap + "</span></button>";
}

function momentsHTML() {
  var photos = DB.photos.filter(photoVisible).slice().sort(function (a, b) {
    return b.date.localeCompare(a.date) || b.seq - a.seq;
  });
  var miles = DB.milestones.filter(function (m) { return m.done && mileVisible(m); });
  var showPhotos = state.momentsFilter !== "里程碑";
  var showMiles = state.momentsFilter !== "只照片";
  var pagePhotos = photos.slice(0, state.momentsShown);
  var tiles = pagePhotos.map(function (ph) {
    var c = PHOTO_COLORS[ph.thumb % PHOTO_COLORS.length];
    return '<button type="button" class="photo-tile" data-action="看大图" data-photo-id="' + ph.id + '">' +
      '<svg viewBox="0 0 200 200" preserveAspectRatio="xMidYMid slice" aria-hidden="true">' +
      '<rect width="200" height="200" fill="' + c[0] + '"/>' +
      '<circle cx="152" cy="46" r="22" fill="' + c[2] + '"/>' +
      '<path d="M0 148c40-30 84-36 124-14 30 11 56 8 76-4v74H0Z" fill="' + c[1] + '"/>' +
      '<g stroke="#8a6a4a" stroke-width="4" stroke-linecap="round" fill="none">' +
      '<path d="M100 172v-42"/><path d="M100 138c0-19 13-30 33-31-1 20-13 31-33 31Z" fill="#a8bf9a"/>' +
      '<path d="M100 126c0-16-11-26-27-27 1 17 11 26 27 27Z" fill="#bccfae"/></g>' +
      '<path d="M72 172h56l4 16c1 4-3 7-7 7H75c-4 0-8-3-7-7Z" fill="#a44230"/></svg>' +
      '<span class="photo-cap">' + shortDate(ph.date) + " · " +
      photoCaption(ph).split(" · ").slice(1).join(" · ") + "</span></button>";
  }).join("");
  var mileRows = miles.map(function (m) {
    return '<button type="button" class="cell-row" data-x="mile-detail" data-v="' + m.id + '">' +
      '<span class="cell-main">' + esc(m.name) + '<span class="cell-sub">' + m.date + " · " +
      ageText(m.date).split(" · ")[0] + '</span></span><span class="pill pill-done">里程碑</span></button>';
  }).join("");
  return subShell("成长时光", "moments",
    "照片 " + photos.length + " 张 · 里程碑 " + miles.length + " 个" +
    (state.familyPreview ? "（家人预览中，按共享范围过滤）" : "") + "，点开看大图",
    '<div class="seg-tabs" role="group" aria-label="筛选">' +
    ["全部", "只照片", "里程碑"].map(function (f) {
      return '<button type="button" data-x="moments-filter" data-v="' + f +
        '" aria-pressed="' + (state.momentsFilter === f) + '">' + f + "</button>";
    }).join("") + "</div>" +
    (showMiles && mileRows ? '<div class="cell-list">' + mileRows + "</div>" : "") +
    (showPhotos ? (pagePhotos.length ? '<div class="photo-grid">' + tiles + "</div>"
      : '<p class="note-line">这里还没有照片' + (state.familyPreview ? "（家人预览看不到）" : "，加一张收到时光里") + "。</p>") : "") +
    (showPhotos && photos.length > state.momentsShown
      ? '<button type="button" class="soft-btn" data-x="moments-more">加载更多（还剩 ' +
        (photos.length - state.momentsShown) + ' 张）</button>' : "") +
    '<button type="button" class="soft-btn" data-action="加照片"' + roAttr() + '>+ 加照片</button>' +
    '<button type="button" class="soft-btn" data-x="poster">生成成长海报（模拟）</button>' +
    '<p class="note-line">照片占位图为示意，落地换真实照片。</p>');
}

registerActions(["mile-detail", "moments-filter", "moments-more", "poster"], function (act, v, el, e) {
  if (act === "mile-detail") {
    var mm = DB.milestones.filter(function (x) { return x.id === v; })[0];
    if (mm) simpleSheet("里程碑详情",
      '<div class="count-big">' + esc(mm.name) + '</div><p class="sheet-note">' +
      mm.date + " · " + ageText(mm.date) + "。家人预览" +
      (mileVisible(mm) ? "能看到。" : "看不到（共享范围外）。") + "</p>" +
      '<button type="button" class="soft-btn" data-goto="growth">去成长页</button>',
      function (box) { box.querySelector("[data-goto]").addEventListener("click", function () {
        closeSheet(false); state.sub = "growth"; state.page = "record"; render(); }); });
  }
  else if (act === "moments-filter") { state.momentsFilter = v; state.momentsShown = 4; render(); }
  else if (act === "moments-more") { state.momentsShown += 4; render(); }
  else if (act === "poster") {
    var lg = latestGrowth();
    simpleSheet("成长海报（模拟）",
      '<div class="poster">' + esc(state.babyName) + " · " + stageHeadline() +
      (lg ? "<br>" + growthLabel(lg) : "") + "<br>照片 " +
      DB.photos.filter(photoVisible).length + " 张 · 里程碑 " +
      DB.milestones.filter(function (m) { return m.done && mileVisible(m); }).length + " 个</div>" +
      '<p class="sheet-note">预览模拟生成，不含私人照片/备注。</p>' +
      '<button type="button" class="primary-btn" data-poster-save>保存到相册（模拟）</button>',
      function (box) {
        box.querySelector("[data-poster-save]").addEventListener("click", function () {
          closeSheet(false); showToast("海报已保存（模拟）"); });
      });
  }
});
