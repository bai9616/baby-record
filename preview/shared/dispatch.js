const previewActions = new Map();
function registerActions(ids, handler) {
  for (const id of ids) {
    if (previewActions.has(id)) throw new Error("重复操作 " + id);
    previewActions.set(id, handler);
  }
}
