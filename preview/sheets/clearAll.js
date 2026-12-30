function clearAllSheet(step) {
    if (step === 2) {
      openSheet("再确认一次",
        '<p class="sheet-note">这是第二次确认。清掉后' + state.babyName +
        '的记录和照片都找不回来，备份也救不回没备过的部分。</p>' +
        '<button type="button" class="soft-btn" data-ca-cancel>先不删了</button>' +
        '<button type="button" class="danger-btn" data-ca-final>确认清除全部</button>',
        function (box) {
          box.querySelector("[data-ca-cancel]").addEventListener("click", function () {
            closeSheet(false); showToast("好，什么都没删");
          });
          box.querySelector("[data-ca-final]").addEventListener("click", function () {
            closeSheet(false);
            showToast("预览页不会真的删除数据");
          });
        });
      return;
    }
    openSheet("清除全部数据",
'<p class="sheet-note">本机 ' + backupCounts().total + ' 条记录、' + backupCounts().photos +
      ' 张照片和家庭共享都会清掉。建议先去备份一次。</p>' +
      '<button type="button" class="soft-btn" data-ca-backup>先去备份</button>' +
      '<button type="button" class="danger-btn" data-ca-next>我知道，继续</button>',
      function (box) {
        box.querySelector("[data-ca-backup]").addEventListener("click", function () {
          closeSheet(false);
          state.version = "redesign"; state.sub = "backup"; state.page = "mine";
          render();
        });
        box.querySelector("[data-ca-next]").addEventListener("click", function () {
          clearAllSheet(2);
        });
      });
  }
