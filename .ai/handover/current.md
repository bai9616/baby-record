# 本轮交接 · Muse 前端源码已交付，待 Codex 接业务与独立复验

定稿来源 preview/UI修改记录-2026-12-30.md 与 preview/muse-ui-final.html（d0a9848）。
87 项逐项核对后补遗漏 20 项、填实空项 2 项，见 [supplement](../pages/supplement-20261231.md)；验收表共 107 项。

## 交付内容（本提交）
- `miniprogram/pages/ui/` 四页：onboarding（选阶段+基础信息必填）、journey（时光：标题后小阶段图标/横轴/阶段过滤/日卡收缩与捏合/日历图例筛选/点日期只选中/顶部照片成长待办疫苗/观察期预标注）、record（汇总可点详情/趋势尿布分小便大便/夜间模式/统一补录/按上次记+撤销/今日待办默认收起）、me（简化家庭卡+列表行+喂养方式同步）。
- `miniprogram/utils/ui2026.js/.wxss`：纯前端逻辑、虚构数据、近白暖纸+陶土红、彩色圆底图标。零生产写入：不读写生产存储、不调云函数。
- `miniprogram/app.json`：注册 UI 四页，底栏时光+记录+我的三栏；旧页面全部保留注册，未删旧代码。我的页底栏图标暂用 tinyjar.png，待补正式图标资源。
- `tests/ui2026.cjs`：35 项模拟自测（喂养过滤/阶段边界/汇总/趋势/待办/日历标记/删除项负向检查/零生产写入/三栏）。

## 启动
微信开发者工具导入 miniprogram/，编译后默认进时光页（虚构数据，刷新重置）。
新用户流程：把 utils/ui2026.js 中 profile.done 改 false 可看首开强制选阶段。

## 接口契约（Codex 接入）
数据字段见 utils/ui2026.js state：profile{stage,nickname,birth,due,role,gender,feeding}、
records[]{date,time,type,sub,amount,minutes}、photos[]{date}、todos[]{date,time,text,done}、
vaccines[]{name,date,done}、family{name,members}、lastFeed{sub,amount}。
Codex 从本 SHA 继承，先列原型与源码差异，逐项接入数据/事件/权限/持久化/失败恢复；
禁止自行改布局、样式、文案、路径、默认值（.ai/rules/ui.md 第3条）。禁止模拟成功代替真实结果。
隐藏入口不得删除历史数据或自动上传；P0 无损升级、数据隔离、云权限归 GPT 正式逻辑。

## 自测与未验（模拟/真机分开）
- 模拟：node tests/ui2026.cjs 35/35 通过；四页 JS 语法与 app.json 校验通过。
- 未验：真机（捏合手感、双尺寸 440×956/402×874 截图、键盘遮挡）、微信开发者工具编译截图、
  仓库 regression/lessons 脚本（本轮未运行，Codex 接入时按 AGENTS.md 执行）、双机/云端/备份（GPT 范围）。
- 待核：亲喂截断阈值、年龄边界算法、疫苗观察内容源版本、水奶计奶量、夜间范围等，见 supplement 冲突节。

## 边界
未合并 main、未上传微信、未发布、未动 1.0.7 体验版。缺项不得报完成；独立复验由 GPT 另起会话按同一 SHA 执行。

## 2026-12-31 PF确认后交 Codex（本轮）
8件待拍板已按推荐确认，见 .ai/decisions/decisions.md 末条与 pending-decisions-20261231.md。
Codex 按107项验收表+8件决策做业务接入，缺项不报完成，模拟/真机分开报；
做完回交 Muse 逐项检查（对照107项+定稿index.html），Muse检查前不算完成。
不合并main、不上传微信、不发布、不动1.0.7体验版。

## R-052 定稿接入 2027-01-01（Codex，暂缓）
本地 codex/muse-final-0101 业务 1762a03590b3e341c59d543ef8aabfcca0cb3dfe，隔离包 ../.tj-dual-rc-TOT1Z7，配置与证据见 .ai/acceptance/muse-0101.md。模拟完成，不代签。预览授权和真机未验。执行 GitHub main 2fb3508 总则与 V1.2，优先于历史轮次规则。

R-052-PREVIEW-01 新增两个函数已回读一致，HTTPS 已接通，网关本机预检范围和本人令牌联调待验，详见 .ai/acceptance/muse-0101.md 末节。
R-052 已有家庭登录修复 73ec835，隔离候选 ../.tj-dual-rc-aytkG0。新设备登录及重试、冷启动、账号与家庭等 7 个定向脚本通过，候选 r052-r11 通过。开发者工具本人原会话恢复，时光家庭态、我的家庭卡及生成只读预览令牌按钮可见，未代签发。真机及令牌联调未验，体验版未动。

R-052 2027-01-01 Codex 按 Muse 7014a33 整改，业务 e7cb84a900ac1fbb4930e56c79b0de2a82fceceb，分支 codex/r052-fix-0101。待办、补录、图表、登录守卫、只读预览，模拟 80/80。12 组中 6 组部分实现，真机与独立复审未验，暂缓。详见 .ai/acceptance/fix-0101.md。
