state.lastBackup = { date: "2026-12-28", kind: "完整备份",
  counts: countsFromSnap(snapshotAll(), "完整备份"), snap: snapshotAll() };

state.importFiles = {
  "完整备份": JSON.parse(JSON.stringify(state.lastBackup)),
  "轻备份": (function () {
    var lb = JSON.parse(JSON.stringify(state.lastBackup));
    lb.kind = "轻备份"; lb.snap.photos = [];
    lb.counts = countsFromSnap(lb.snap, "轻备份");
    return lb;
  })()
};
readAddress();
