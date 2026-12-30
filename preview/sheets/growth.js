function growthSheet() {
  var types = [["body", "身高体重", "量一次记下来"], ["mile", "里程碑", "会抬头、会翻身"],
    ["diary", "日记", "写一句今天的事"], ["photo", "照片", "收到时光里"]];
  openSheet("记成长",
    '<div class="opt-grid">' + types.map(function (t, i) {
      return '<button type="button" class="opt-tile" data-gr-type="' + t[0] +
        '" aria-pressed="' + (i === 0) + '"><div class="ot">' + t[1] +
        '</div><div class="os">' + t[2] + "</div></button>";
    }).join("") + '</div><div data-gr-form></div>',
    function (box) {
      var formBox = box.querySelector("[data-gr-form]");
      function showForm(type) {
        if (type === "photo") { photoSheet(); return; }
        var lg = latestGrowth();
        var html = "";
        if (type === "body") {
          html = fieldHTML("身高 cm", "grHeight", lg ? lg.height : "", "number") +
            fieldHTML("体重 kg", "grWeight", lg ? lg.weight : "", "number") +
            fieldHTML("头围 cm", "grHead", lg ? lg.head : "", "number") +
            fieldHTML("哪一天量的", "grDate", TODAY, "date");
        } else if (type === "mile") {
          var undone = DB.milestones.filter(function (m) { return !m.done; })[0];
          html = fieldHTML("里程碑", "grMile", undone ? undone.name + "了" : "新本事") +
            fieldHTML("哪一天", "grDate", TODAY, "date");
        } else {
          html = '<div class="field"><label for="grDiary">日记</label>' +
            '<textarea id="grDiary" placeholder="今天' + state.babyName + '……"></textarea></div>' +
            fieldHTML("哪一天", "grDate", TODAY, "date");
        }
        formBox.innerHTML = html +
          '<button type="button" class="primary-btn" data-gr-save>保存</button>';
        formBox.querySelector("[data-gr-save]").addEventListener("click", function () {
          if (!guardWrite()) return;
          var dateEl = document.getElementById("grDate");
          var date = (dateEl || {}).value || "";
          if (!validDateStr(date)) { markInvalid(dateEl, "日期还没填或不对"); return; }
          if (date > TODAY) { markInvalid(dateEl, "不能记未来的日期"); return; }
          if (type === "mile" && !(document.getElementById("grMile").value || "").trim()) {
            markInvalid(document.getElementById("grMile"), "里程碑还没填"); return;
          }
          if (type === "diary" && !(document.getElementById("grDiary").value || "").trim()) {
            markInvalid(document.getElementById("grDiary"), "日记还没写"); return;
          }
          if (type === "body") {
            var made = addGrowthRecord(document.getElementById("grHeight").value,
              document.getElementById("grWeight").value,
              document.getElementById("grHead").value, date, NOW_TIME);
            closeSheet(false);
            commitAdd([made.rec], "已记身高 " + made.g.height + "cm · " + date + "，成长和时光跟着变了");
          } else if (type === "mile") {
            var name = (document.getElementById("grMile").value || "新本事").trim();
            var existing = DB.milestones.filter(function (m) {
              return !m.done && (m.name === name || m.name + "了" === name);
            })[0];
            var mile = existing || { id: "m" + (++DB.seq), name: name, seq: DB.seq,
              scope: state.sharedMode, owner: state.account };
            if (!existing) DB.milestones.push(mile);
            mile.name = name; mile.done = true; mile.date = date;
            var rec = addRecord({ type: "other", editType: "日记", date: date,
              milestoneId: mile.id, label: "里程碑 · " + name });
            closeSheet(false);
            commitAdd([rec], "里程碑已记：" + name + " · " + date);
          } else {
            var diary = (document.getElementById("grDiary").value || "").trim();
            var rec2 = addRecord({ type: "other", editType: "日记", date: date,
              label: "日记 · " + diary, extra: { diary: diary } });
            closeSheet(false);
            commitAdd([rec2], "日记已记到 " + date);
          }
        });
      }
      box.querySelectorAll("[data-gr-type]").forEach(function (el) {
        el.addEventListener("click", function () {
          box.querySelectorAll("[data-gr-type]").forEach(function (c) {
            c.setAttribute("aria-pressed", c === el ? "true" : "false");
          });
          showForm(el.getAttribute("data-gr-type"));
        });
      });
      showForm("body");
    });
}
