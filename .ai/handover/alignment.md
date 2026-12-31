# R-052 本地业务接入 · 2026-12-31
此文件优先于 current.md 历史交接。Muse 负责 HTML，Codex 负责业务及自测，GPT 独立验收，PF 决策与发布。
- 工作目录 D:\baby\baby-record\.tj-business，分支 codex/r052-muse-business。根目录及 .tj-final52 的业务修改均保留。未推送、未合并、未部署、未上传、未改体验版。
- 远端 main 9c60e40，交接 70b7f53。D:\baby\TinyJar-Muse-UI\index.html 与交接 preview/muse-ui-final.html 统一换行后一致，107 个编号逐个相同。原型内联资源。原业务分支 3a2cf82 加原工作区 1.0.8 业务快照 eff779d。因交接分支四个 UI 页面只有内存样例，从业务基线接入，未将其模拟存储并入正式包。
- 业务 SHA 5b4a0fb5058aca3d14d5c77fddf4d9a15c48fdd0。源码默认保留旧版路由，家庭版用 node scripts/dual-candidate.cjs 隔离生成。本轮候选 .tj-dual-rc-gODPAm 只供本地核对，禁止连生产试写。docs/R052-108验证.md 是此前历史记录。
- 已查 R-045-家庭共享与填写、R-052-页面交接、验收编号、缺陷案例库。补记跨页编辑。node scripts/lessons.cjs check 和 node .ai/check.cjs，严格模式预期不放行。
## 四页映射
首开与时光在 miniprogram/pages/journey，日历使用 utils/journeyMonth.js。记录 pages/timeline + components/feeding。我的 pages/me/account.wxml 与 accountPage.js。家庭 pages/family、utils/sharedLedger.js、cloudfunctions/tinyFamily。备份 pages/vault、utils/vault.js。每项见 acceptance/results.json，目前部分位置为模块级锚点。
## 八件决定
1. 亲喂 5/10 分钟、超 2 小时确认及换侧沿用 feeding。2. 生日及完整月龄沿用 photoTimeline，日卡排除待办和疫苗提示。3. 接种仅显示通用提示，不推算待核天数。4. 家庭卡仅人数。5. 夜间开关本机持久化，记录页生效。6. 孕期可跳，出生后必填，水奶与吸奶按现有业务统计。7. 近7/30天截至选中日，混合尿布分项双计。8. 安全9项独立验收。
## 验证与未完成
- 107原项中41项已实现待验证、57部分、9安全待验。另11项补查中8项已实现待验证、3部分。整项独立通过0。分组通过不代表验收。原87项含摘要行，保持追溯。
- Node 26.15，TINYJAR_104 指向 .tj-audit104/miniprogram，TINYJAR_OLD 指向 .tj-v3-4695/miniprogram，NODE_PATH 使用 .tj-issue5-tools/node_modules，CHROMIUM_PATH 指向本机 Edge。node scripts/regression.cjs 72/72。虚构双端、只读、重试、隔离、备份、旧包升级及家庭水奶跨页编辑回填。未使用真实生产数据。无双机、真实断网、真实旧包原地升级或云端实测证据。
- 微信 wcc/wcsc 本地编译 22 WXML、19 WXSS。工作区运行 node .ai/render.cjs 读取上级 .tj-business-wxml.js 编译产物。screenshots/business 下四页两档各一对，-m 为原型。小程序为浏览器模拟模板，样本不同，原生栏、图片、组件内部、弹窗与手势不作通过。未完成同数据视觉验收。
- 下一批优先阶段飞回、账号弹层、日历及日卡、历史与复合编辑、弹窗逐屏状态和同数据回归。私人备注不得通过同步、备份以外的对外入口自动发送。未完成不得签收。
