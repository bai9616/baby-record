上午 14 项本地整改见 [morning14](../acceptance/morning14.md)。冷启动、家庭档案与历史仍待核实。
# 2027-01-02 最新全量定稿复核（尚未签收）
见 [muse-full-recheck-0102.md](../acceptance/muse-full-recheck-0102.md)。旧体验版 08bdae4 有明确交接遗漏；补剂共用云服务未部署，现已修订候选代码但发布门禁未满足。不要以历史 83/83 模拟替代当前候选、逐屏或真机验收。

最新候选 d5cd195，R5、R11、R2 见 .ai/acceptance/round4.md。后续按 .ai/acceptance/standard.md 执行。

最新三路复测见 .ai/acceptance/round3.md。业务 83fc607，R5、R11、R2、R4、R10 已整改待复测。

本轮以 [R4 与 R11 确认记录](../acceptance/r4-r11.md) 为准。业务 11e6f5e，历史待定口径已更新。

最新复测见 .ai/acceptance/r11-round2.md，业务 4a24906，五项待复测，R11 移除成员口径和 R4 待定。

# 当前轮 codex/r052-muse-r11 @ 5e1aa281b2af880b1accc9e87f7c3d8d69e599e6

先读 ../acceptance/r11.md。R1–R3、R5–R11 已实现待验证，R4 待 PF。旧轮记录如下。

# R-052 本轮交接

优先读 ../acceptance/muse-retest.md 与 device.md。业务 212d3ccea8192e3c7a3ff9fcda508bc86a1fdc69，启动组合 df9c9f78bbf8855460424d5b62a583b373efba3e。14项中11项已实现待验证、3项保留原要求差异（calendar-26-4/5/7，按决策3仅通用提示与当日联动）。全118项共106待验证、3部分、9安全暂无法验证，独立验收0。73/73、74/74、75/75分别为不同工作树模拟，禁止累加。已复用家庭填写、弹窗经验，新增异步启动经验。无上传、部署、推送或 main 合并。

## 以下为上轮交接，旧统计仅供追溯

分支 codex/r052-muse-business，业务 2379316e72fd0ec1fca5f042294b953e4663137f。未推送、合并、部署、上传或发布，未动陶陶妈 1.0.7。D-60 仅设计。
本地 Muse 定稿与交接版本一致。沿用下方八件决定和安全规则。以本节及 acceptance/results.json 为最新进度。
- 427fec6 阶段与手势、睡眠、日历、草稿及账号弹层。8d809d2 六岁后历史、奶粉及权限。
- 048ccc9 日历周一开头、图例、月份、分类详情和成长补录。2379316 混排保持原编辑索引。
- 原60项中46项已实现待验证，14项部分实现。全118项中95项已实现待验证，14项部分实现，9项安全暂时无法验证。整项独立通过0。未发现单列未开发行，不能推断无遗漏。
- 遗留见 differences.md。决策3限制逐针医学文案与观察期，不补造。优先复核账号隔离下的返回、复合明细、V3改期权限、全页图标及原生键盘。真机见 acceptance/device.md。
- node scripts/regression.cjs 73/73 模拟通过，含双端、只读、断网重试、旧版升级与备份。严格验收仍阻断。
- wcc 22、wcsc 19。本地 Edge 编译模板模拟，screenshots/business/index.html 两档各12组，记录基准为15条虚构记录，含进行中睡眠。图片、系统栏、原生组件和部分待办状态存在差异，非像素一致结论。已核 R-045 和缺陷库，补记弹窗入口经验。

## 以下为历史交接，旧数量与候选目录不作当前结果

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

## R-052 2027-01-01 微信开发版 1.0.9
PF 确认此前无正式版，实际使用 1.0.8 体验版。f233358，dual-candidate 构建，现有环境 tinyFamily 部署成功，回读一致 Active。76/76 模拟通过，微信上传成功 990134 字节。真机待验，未提审、未发布。GitHub 说明 codex/release-notes-109 523edf2。
上传备注：家庭记录与时光联动，优化登录恢复、家庭加载和断网重试。修复喂养编辑、逾期待办和异常待传记录。请用测试账号双机核对同步、只读权限与退出。构建 f233358。

R-052 2027-01-01 1.0.9 同包重传成功，取代上次微信项目备注。原包与重新构建无差异，回执 success，990134 字节，未重新部署或提审。
优化小程序启动和家庭数据加载速度，支持记住登录状态。完善家庭共享与记录同步，优化喂养记录、待办提醒和疫苗日历，修复网络异常时记录同步失败等问题，提升使用流畅度和稳定性。

R-052 2027-01-01 Codex 按 Muse 7014a33 整改，业务 e7cb84a900ac1fbb4930e56c79b0de2a82fceceb，分支 codex/r052-fix-0101。待办、补录、图表、登录守卫、只读预览，模拟 80/80。12 组中 6 组部分实现，真机与独立复审未验，暂缓。详见 .ai/acceptance/fix-0101.md。
