# R-052 第二批 Muse 前端 UI 交接

基线 f91e5d73953db31cbeb5f3b21d09245cf1e274a9（家庭版模板）。分支 muse/r047-ui。
未合并 main、未上传微信、未发布、未改版本号，只用虚构数据。

## 变更文件（仅 UI 范围）
- 新增 `miniprogram/components/feeding/index.{js,wxml,wxss,json}`（tj-feeding）
- `miniprogram/pages/timeline/timeline.wxml`：挂 tj-feeding（feeding/feedingError/feedingSaved/feedingEdit、sharedMode 只读判定、bind:feeding="onFeeding"）；汇总纯亲喂日显示「X 分钟亲喂」不显示 0 ml（用 Codex 的 summary.knownMl/breastMin）
- `miniprogram/pages/home/home.wxml`：已出生区挂 tj-feeding variant=entry
- `miniprogram/pages/settings/settings.wxml`：档案区挂 tj-feeding variant=settings（切换方式/添加另一方式）
- `miniprogram/pages/record/record.wxml`：喂奶表单顶部挂 tj-feeding（feeding 数据与页面 JSON 注册归 Codex，未提供时组件不渲染，原表单原样保留）
- 本交接文档

未改：页面 JS/JSON、utils、测试、云函数、backup.js。页面 JSON 注册 `tj-feeding: /components/feeding/index` 与联调归 Codex。

## 接口对接（按 Issue #5 首帖+保存事件帖）
- 属性 feeding={status,mode,lastMethod,amounts,timer,lastSide}；status unset/skipped/done，mode breast/formula/mixed
- 事件 triggerEvent('feeding', detail)，页面 bind:feeding="onFeeding"
- action：configure(mode)、skip、start(side L/R)、pause、resume、switch(side)、finish、save、cancel（取消不发写事件）
- save detail={action:'save',id:表单稳定ID,ts:开始毫秒,items,useTimer}；计时结束 useTimer=true 时 items 只传补奶；编辑另带 edit:true
- items：[{method:'direct',leftMs,rightMs},{method:'formula',ml},{method:'bottle',ml}]，同次补奶同一数组
- 页面 feedingError 时组件保留输入与同一 formId 重试；feedingSaved 返回成功 id 后组件关表单
- 纯奶粉 mode=formula 时记录页不渲染新入口，原快捷喂奶卡位置/步骤/预设/最近成功奶量原样；首页仅留「＋ 添加母乳喂养」
- 母乳页「＋ 添加奶粉喂养」先确认，确认才 configure mixed 并打开奶粉填写，取消不变；奶粉反向添加母乳同理
- 混合「记一次」按 lastMethod；各瓶喂奶量分别带入 amounts.formula / amounts.bottle

## 自测（分开写）
- 模拟：组件 JS harness（mock Component）事件断言通过：引导 configure/skip、添加取消不发事件、确认转混合带入 150 ml、计时结束同次补奶 items 只含补奶且 useTimer、失败重试同一 id、saved 关表单、瓶喂带入 90 ml、手动亲喂左右分钟转 ms。
- 模拟回归：基线 f91e5d73 隔离克隆 `node scripts/regression.cjs` 57/61，4 项（dual-browser/journey-layout/shared-layout/upgrade4695）缺 Playwright 环境未验，不计通过。本批只改 WXML/WXSS 与新组件，回归未覆盖组件渲染。
- lessons：基线无 scripts/lessons.cjs；main 副本 `node scripts/lessons.cjs check` 通过（经验检查通过 1）。待补经验见下，未登记进 main。
- 实际运行：无微信开发者工具/Chromium，未截图；可点击原型见首批 docs/R-047/prototype.html（虚构数据）。
- 真机：未验（键盘/大字/320·390·440 宽度、双机、只读数据层、计时锁屏恢复）。

## 待补经验（未登记，交 Codex 同步 main）
R-052-喂养UI接入；场景：新增喂养方式接入已有记录页；经验：纯奶粉快捷卡原样保留、新入口只做加法，添加另一方式先确认才 configure、取消不发写事件，保存失败保留输入与稳定 formId 重试；验收：旧版 150 ml 补录默认 150 ml、逐屏对照点击次数、纯亲喂日汇总不显示 0 ml；证据：本交接与组件 harness，模拟通过，真机待验。
