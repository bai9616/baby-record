// Stable links contain only view options. Never serialize form input or account state.
const directory = document.getElementById("pageDir");
const sheetParents = {
  firstStage: "home", feedGuide: "record", breast: "record", batch: "record",
  feedback: "mine", createFamily: "family", restore: "backup", photo: "time",
  pumping: "record", entries: "record", detail: "record", backfill: "record",
  reminder: "record", preset: "record", growthSheet: "time", pickDate: "record",
  familySheet: "mine", profile: "mine", security: "mine", vaccinePlan: "vaccine",
  inviteCode: "family", backupNow: "backup", clearCache: "settings", clearAll: "settings"
};
let activePanel = "";

function syncPreviewAddress() {
  const page = state.sub || state.page;
  const route = activePanel ? "sheet:" + activePanel : page;
  const params = new URLSearchParams();
  if (state.device === "17") params.set("device", "17");
  if (state.version === "current") params.set("version", "current");
  if (state.night) params.set("night", "1");
  if (activePanel === "detail" && ["diaper","sleep"].includes(detailState?.tab)) {
    params.set("tab", detailState.tab);
  }
  const hash = "#" + route + (params.size ? "?" + params : "");
  if (location.hash !== hash) history.replaceState(null, "", hash);
  directory.value = route;
  document.title = (directory.selectedOptions[0]?.text || NAV[page]) + " · 小陶罐";
  document.getElementById("copyRoute").textContent = "复制编号 " + hash;
}

function showPreview(target, detailTab) {
  const panel = target.startsWith("sheet:") ? target.slice(6) : "";
  const page = Object.hasOwn(sheetParents, panel) ? sheetParents[panel] : target;
  state.editingId = null;
  state.sub = Object.hasOwn(PARENT, page) ? page : null;
  state.page = state.sub ? PARENT[page] : (["time","record","mine"].includes(page) ? page : "record");
  if (state.sub || panel) state.version = "redesign";
  render();
  if (panel === "detail" && ["diaper","sleep"].includes(detailTab)) detailSheet(detailTab);
  else if (Object.hasOwn(sheetParents, panel)) openSheetByName(panel, directory);
  fitPhone();
}

function readAddress() {
  const [target, query] = location.hash.slice(1).split("?");
  const options = new URLSearchParams(query);
  state.device = options.get("device") === "17" ? "17" : "pm";
  state.night = options.get("night") === "1";
  state.version = options.get("version") === "current" && !state.night ? "current" : "redesign";
  document.querySelectorAll("[data-device]").forEach(b => {
    b.setAttribute("aria-pressed", String(b.dataset.device === state.device));
  });
  showPreview(target, options.get("tab"));
}

directory.addEventListener("change", () => {
  state.version = "redesign";
  showPreview(directory.value);
});
window.addEventListener("hashchange", readAddress);
document.getElementById("copyRoute").addEventListener("click", async () => {
  const code = location.hash;
  try {
    await navigator.clipboard.writeText(code);
    showToast("已复制 " + code);
  } catch {
    window.prompt("复制页面编号", code);
  }
});
