# 小陶罐 · 页面预览

下载或检出整个分支，双击 `preview/index.html`。页面使用虚构数据，刷新会重置操作。无须启动服务。只想传一个文件时，在仓库根目录运行 `node scripts/ui-preview.cjs`，取本机的 `.ui-output/preview.html`。

在页面目录选择页面或弹窗，点「复制编号」。输入“记录页，把今日汇总数字放大”或“#sheet:batch，缩短每行高度”即可定位。复制的编号仅记录页面、机型、日夜和版本，表单数据不会跟着传递。编号接在 HTML 文件名后面可直接打开，如 `index.html#vaccine?device=17&night=1`。

## 页面索引

每个页面对应一个同名脚本，局部样式放在同目录同名 CSS，通用样式在 `shared/`。最后一列对应小程序候选版的页面目录名，供对照。预览单独运行，修改后仍需在小程序里落实和验收。

| 页面 | 编号 | 预览源码 | 小程序 |
| --- | --- | --- | --- |
| 时光 | #time | [time.js](pages/time.js) | journey |
| 记录 | #record | [record.js](pages/record.js) | timeline |
| 我的 | #mine | [mine.js](pages/mine.js) | me |
| 首页 | #home | [home.js](pages/home.js) | home |
| 成长 | #growth | [growth.js](pages/growth.js) | growth |
| 接种计划 | #vaccine | [vaccine.js](pages/vaccine.js) | vaccine |
| 档案与设置 | #settings | [settings.js](pages/settings.js) | settings |
| 记录编辑 | #recordEdit | [recordEdit.js](pages/recordEdit.js) | record |
| 成长时光 | #moments | [moments.js](pages/moments.js) | moments |
| 交接提醒报告 | #care | [care.js](pages/care.js) | care |
| 家庭空间 | #family | [family.js](pages/family.js) | family |
| 历史共享 | #history | [history.js](pages/history.js) | history |
| 加密备份 | #vault | [vault.js](pages/vault.js) | vault |
| 备份与恢复 | #backup | [backup.js](pages/backup.js) | backup |

[弹窗目录](sheets/)中，`#sheet:batch` 是批量补录，`#sheet:breast` 是亲喂计时，`#sheet:pumping` 是吸奶。`entries`、`growthSheet`、`familySheet` 分别对应 entryManage.js、growth.js、family.js。详情支持 `#sheet:detail?tab=diaper` 和 `#sheet:detail?tab=sleep`。24 个入口可直达，另外 6 个弹窗依赖上一步的选项或数据。旧版家庭页 legacy 仍在小程序候选版，预览沿用原有 14 页面范围。

## 本地检查与截图

在仓库根目录使用 Node.js 20 以上版本。开发环境需要 Playwright 及 Chromium，可运行 `npm install --no-save --package-lock=false playwright` 和 `npx playwright install chromium`，已有浏览器可设置 CHROMIUM_PATH。直接打开页面无需安装。

| 用途 | 命令 |
| --- | --- |
| 只看记录和补录 | `node tests/ui-preview.cjs record sheet:backfill` |
| 生成默认日间截图 | `node tests/ui-preview.cjs` |
| 两个机型、日夜模式共 152 组 | `node tests/ui-preview.cjs --all` |
| 只检查，省去截图 | `node tests/ui-preview.cjs --all --check` |

打开 `.ui-output/index.html` 查看本次截图。点击标题进入可操作页面，点击图片放大，长图可查看滚动部分。首屏以原始机型尺寸拍摄，长图会展开容器。所有生成文件均在本机，勿提交。检查覆盖入口、横向溢出和部分交互，微信环境另验。

只改对应页面和弹窗，公共事件位于 `shared/render.js` 与 `shared/events.js`。修改后先按编号复现并截图，再按影响范围运行组合检查。直接提供页面名、期望变化或复现步骤即可，不要求逐页提供参考截图。
