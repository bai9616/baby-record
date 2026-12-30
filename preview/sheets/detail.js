function detailSheet(tab, range) {
  tab = tab || "feed";
  range = range || { fromD: recDateStr(), fromT: "00:00", toD: recDateStr(), toT: "23:59" };
  detailState = { tab: tab, range: range };
  activePanel = "detail";
  syncPreviewAddress();
  var titles = { feed: "喂奶详情", diaper: "尿布详情", sleep: "睡眠详情" };
  var tabs = [["feed", "喂奶"], ["diaper", "尿布"], ["sleep", "睡眠"]].map(function (t) {
    return '<button type="button" data-detail-tab="' + t[0] + '" aria-pressed="' +
      (t[0] === tab) + '">' + t[1] + "</button>";
  }).join("");
  openSheet(titles[tab],
    '<div class="seg-tabs" role="group" aria-label="详情类型">' + tabs + "</div>" +
    '<p class="sheet-note">自定义跨天起止，只统计所选范围内的部分；睡眠跨界会裁剪。每条标了和上一条的间隔。' +
    (canWrite() ? "" : "家庭只读：只能看，不能改。") + "</p>" +
    '<div class="range-grid">' +
      '<div><label for="rangeFromD">开始日期</label><input id="rangeFromD" type="date" value="' + range.fromD + '"></div>' +
      '<div><label for="rangeFromT">开始时间</label><input id="rangeFromT" type="time" value="' + range.fromT + '"></div>' +
      '<div><label for="rangeToD">结束日期</label><input id="rangeToD" type="date" value="' + range.toD + '"></div>' +
      '<div><label for="rangeToT">结束时间</label><input id="rangeToT" type="time" value="' + range.toT + '"></div>' +
    "</div><div data-detail-body></div>",
    function (box) {
      function readRange() {
        return { fromD: box.querySelector("#rangeFromD").value || recDateStr(),
          fromT: box.querySelector("#rangeFromT").value || "00:00",
          toD: box.querySelector("#rangeToD").value || recDateStr(),
          toT: box.querySelector("#rangeToT").value || "23:59" };
      }
      function gapText(rec, prev) {
        if (!prev) return " · 范围内第一条";
        var m = Math.round((recStartMs(rec) - recStartMs(prev)) / 60000);
        return " · 距上一条 " + fmtDurLong(m);
      }
      function entry(rec, title, sub) {
        return '<div class="sheet-entry" data-entry-id="' + rec.id + '"><div class="e-main">' +
          '<div class="e-title">' + title + '</div><div class="e-sub">' + sub + "</div></div>" +
          '<button type="button" class="e-btn" data-entry-edit="' + rec.id + '"' + roAttr() + '>编辑</button>' +
          '<button type="button" class="e-btn del" data-entry-del="' + rec.id + '"' + roAttr() + '>删除</button></div>';
      }
      function paint() {
        var r = readRange(); detailState = { tab: tab, range: r };
        var fromMs = dtMs(r.fromD, r.fromT), toMs = dtMs(r.toD, r.toT) + 59999;
        var body = box.querySelector("[data-detail-body]");
        if (!validDateStr(r.fromD) || !validDateStr(r.toD) || fromMs > toMs) {
          body.innerHTML = '<div class="sheet-total"><span data-sheet-total>0</span></div>' +
            '<p class="sheet-note">开始时间比结束时间晚，换一下再看。</p>'; return;
        }
        var recs = DB.records.filter(function (rec) {
          if (rec.type !== tab) return false;
          if (state.familyPreview) { if (!recVisible(rec)) return false; }
          else if (rec.scope !== state.sharedMode) return false;
          if (tab === "sleep") return recEndMs(rec) > fromMs && recStartMs(rec) <= toMs;
          var ms = recStartMs(rec); return ms >= fromMs && ms <= toMs;
        }).sort(function (a, b) { return recStartMs(a) - recStartMs(b); });
        var totalHtml = "", entries = "";
        if (tab === "feed") {
          var total = recs.reduce(function (a, rec) { return a + feedMl(rec); }, 0);
          var unknown = recs.filter(function (x) { return x.amount == null && !x.items; }).length;
          totalHtml = '<span data-sheet-total>' + total + ' ml</span> <small data-detail-count>· ' +
            recs.length + " 次" + (unknown ? "（" + unknown + " 次量未知不计入）" : "") + "</small>";
          entries = recs.map(function (rec, i) {
            return entry(rec, rec.kind === "亲喂" && !rec.items
              ? "亲喂 " + (rec.minutes || 0) + " 分钟" + (rec.amount ? " + 瓶喂 " + rec.amount + " ml" : "")
              : recordLabel(rec).replace(/^喂奶 · /, ""),
              (rec.date === TODAY ? "今天" : rec.date) + " " + rec.time + gapText(rec, recs[i - 1]));
          }).join("");
        } else if (tab === "diaper") {
          totalHtml = '<span data-sheet-total>' + recs.length + ' 次</span> <small data-detail-count>· 尿布</small>';
          entries = recs.map(function (rec, i) {
            return entry(rec, "尿布 · " + rec.kind,
              (rec.date === TODAY ? "今天" : rec.date) + " " + rec.time + gapText(rec, recs[i - 1]));
          }).join("");
        } else {
          var clippedTotal = 0;
          entries = recs.map(function (rec, i) {
            var fullMin = Math.round((recEndMs(rec) - recStartMs(rec)) / 60000);
            var clipMin = Math.max(0, Math.round((Math.min(recEndMs(rec), dtMs(r.toD, r.toT)) -
              Math.max(recStartMs(rec), fromMs)) / 60000));
            clippedTotal += clipMin;
            return entry(rec, "睡眠 " + rec.time + "–" + (rec.endTime || ""),
              (rec.date === TODAY ? "今天" : rec.date) + " · 睡了 " + fmtDurLong(fullMin) +
              (clipMin < fullMin ? " · 范围内 " + fmtDurLong(clipMin) : "") + gapText(rec, recs[i - 1]));
          }).join("");
          var ongoing = 0;
          if (state.sleeping && state.sleepScope === state.sharedMode) {
            var oStart = dtMs(state.sleepStartDate, state.sleepStart), oEnd = dtMs(TODAY, NOW_TIME);
            if (oEnd > fromMs && oStart <= toMs) {
              ongoing = Math.max(0, Math.round((Math.min(oEnd, dtMs(r.toD, r.toT)) -
                Math.max(oStart, fromMs)) / 60000));
              clippedTotal += ongoing;
              entries += '<div class="sheet-entry"><div class="e-main">' +
                '<div class="e-title">正在睡 ' + state.sleepStart + "–现在（" + state.sleepOwner + '记的）</div>' +
                '<div class="e-sub">今天 · 已睡 ' + fmtDurLong(ongoingSleepMin()) + "</div></div>" +
                '<span class="pill pill-plain">进行中</span></div>';
            }
          }
          totalHtml = '<span data-sheet-total>' + fmtDur(clippedTotal) + '</span> <small data-detail-count>· ' +
            (recs.length + (ongoing ? 1 : 0)) + " 段" + (ongoing ? "，含正在睡" : "") + "</small>";
        }
        body.innerHTML = '<div class="sheet-total">' + totalHtml + "</div>" +
          '<div class="sheet-entries">' +
          (entries || '<p class="sheet-note">这个范围里没有记录，换个起止时间看看。</p>') + "</div>";
        body.querySelectorAll("[data-entry-edit]").forEach(function (el) {
          el.addEventListener("click", function () {
            if (!guardWrite()) return;
            state.editingId = el.getAttribute("data-entry-edit");
            state.returnDetail = { tab: tab, range: readRange() };
            closeSheet(false);
            state.version = "redesign"; state.sub = "recordEdit"; state.page = "record";
            render();
          });
        });
        body.querySelectorAll("[data-entry-del]").forEach(function (el) {
          el.addEventListener("click", function () {
            if (!guardWrite()) return;
            var snap = snapshotAll();
            var removed = removeRecordById(el.getAttribute("data-entry-del"));
            if (!removed) return;
            removeLinked(removed.rec);
            if (removed.rec.scope === "family" && !removed.rec.pending &&
                state.shareRange !== "停止共享")
              state.pendingDeleteQueue.push({ owner: state.account,
                author: state.role, seq: removed.rec.seq, date: removed.rec.date,
                label: removed.rec.date + " " + removed.rec.time + " " +
                  recordLabel(removed.rec) });
            refreshData();
            showUndo("已删除这条，汇总和趋势跟着变了", function () { restoreAll(snap); refreshData(); });
          });
        });
      }
      box.querySelectorAll("[data-detail-tab]").forEach(function (el) {
        el.addEventListener("click", function () { detailSheet(el.getAttribute("data-detail-tab"), readRange()); });
      });
      ["rangeFromD", "rangeFromT", "rangeToD", "rangeToT"].forEach(function (id) {
        var input = box.querySelector("#" + id);
        input.addEventListener("change", paint); input.addEventListener("input", paint);
      });
      paint();
    });
}
