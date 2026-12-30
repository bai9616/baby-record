var SUB_HTML = { home: homeHTML, growth: growthHTML, vaccine: vaccineHTML,
  settings: settingsHTML, recordEdit: recordEditHTML, moments: momentsHTML,
  care: careHTML, family: familyHTML, history: historyHTML, vault: vaultHTML,
  backup: backupHTML };

document.querySelectorAll("[data-page]").forEach(function (b) {
  b.addEventListener("click", function () {
    state.page = b.getAttribute("data-page");
    state.sub = null;
    state.editingId = null;
    render();
  });
});

document.querySelectorAll("[data-version]").forEach(function (b) {
  b.addEventListener("click", function () {
    state.version = b.getAttribute("data-version");
    if (state.version !== "redesign") { state.night = false; state.sub = null; }
    render();
  });
});

document.querySelectorAll("[data-mode]").forEach(function (b) {
  b.addEventListener("click", function () {
    state.night = b.getAttribute("data-mode") === "night";
    if (state.night) state.version = "redesign";
    render();
  });
});

document.querySelectorAll("[data-device]").forEach(function (b) {
  b.addEventListener("click", function () {
    state.device = b.getAttribute("data-device");
    document.querySelectorAll("[data-device]").forEach(function (c) {
      c.setAttribute("aria-pressed", c === b ? "true" : "false");
    });
    fitPhone();
    syncPreviewAddress();
  });
});

window.addEventListener("resize", fitPhone);
