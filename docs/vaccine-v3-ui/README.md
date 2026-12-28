# 疫苗 V3 前端 UI 专项交接（Issue #4 / R-025）

Muse 交付可复用小程序展示组件 + 虚构演示，交 Codex 业务接入与复审。本目录不含真实家庭数据；模拟保存明确标注，**不宣称已写入**。未合并、未发布、未上传微信、未部署、未操作 D-60。真机未验。

## 基线与已核对经验

- 工作分支 `muse/vaccine-v3-ui`，从 `codex/vaccine-v3-handoff` 的 f91e5d73953db31cbeb5f3b21d09245cf1e274a9 独立建。开工前查远端：无同名分支、无其他疫苗 UI 工作分支，Issue #4 此前无评论，未发现重复实现。
- 已读 main 最新 AGENTS.md（9c60e4068979f88cfaa6d6ce7f51526a4df04c01）、docs/缺陷案例库.md、f91e5d7 的 docs/vaccine-v3 交接与清单（5.1、5.3、5.5、5.7、5.8、第 6 章），对照 1.0.7 疫苗原页（月历网格、上月/下月、地区选择器、三种模式、编辑弹层）与记录页习惯、R-034 奶油杏桃暖色（底 #FFF8EF、主按钮 #FF9870 配 #4A302B、次按钮 #FFE7DC 配 #A44230、辅助字 #795E56）。
- 已核对经验 **R-045-家庭共享与填写**（main AGENTS.md）：新增能力复用原表单/原操作，只查入口存在会漏默认值、操作次数、跳转目标变化。本次落实：单剂沿用原快捷路径（原名/日期/剂次优先，批号费用备注展开）、地区选择器与三种模式沿用原页、月历沿用上月/下月/点日期、家庭视图只展示公共资料；操作对照见 `操作对照.md`。缺陷案例库五项（R-020-01/02、R-029-01/02、R-021-01）为照片/日期/删除类，与纯展示组件无直接对应，已逐项核对无同类风险（组件不读写文件、不算日期、不删数据）。
- 保留陶陶妈已用顺手操作：不改底栏、不在记录页复制待办、常用路径不增步骤（见操作对照）；确需变动处列明并保留旧路径待 PF 确认。
- 经验登记待补：基线 f91e5d7 不含 main 9c60e40 的 `scripts/lessons.cjs` 与 `.github/workflows/lessons.yml`，且 Issue 文件范围只允许 `miniprogram/components/vaccine-ui/` 与 `docs/vaccine-v3-ui/`，故未运行 `node scripts/lessons.cjs check`、未改 AGENTS.md/scripts/.github。可直接登记的待补经验全文见 `测试记录.md`「复盘与待补经验」，交 Codex 获准同步 main；不得声称已进 main。PR 触发 lessons 工作流的实际效果待验证。

## 组件清单（miniprogram/components/vaccine-ui/）

统一入参：`model`（Object，外部传入的结果）、`theme`（`light`/`dark`）、`largeFont`（Boolean）。统一事件载荷：`{ intent, id, groupId }`，`fieldchange` 另带 `{ field, value }`（用户输入原样回传）。组件 JS 仅展示与派发事件：不判断剂次、不生成日期、不推断权限、不读写存储、不发请求。

| 组件 | 对应 | model 关键字段 | 事件 |
|---|---|---|---|
| `vu-home` | UI-01 首页/月历 | regionLabel、planState（unset/empty/active）、next、countsLabel、monthLabel、weekdays、cells[{id,day,selected,today,marks[{label,tone}]}]、dayTitle、dayItems、loading、errorText | tapregion、tapadjust、taprecord、tapcreateplan、tapmonth（intent=prev/pick/next-month）、tapday（id=日期稳定 ID）、tapitem（id）、tapretry |
| `vu-register` | UI-02 登记/补录 | title、modeLabel、sharedLabel、hint、dateLabel、place、items[{id,name,doseLabel,routeLabel,statusLabel,expanded,lot,feeText,note,errorText,removable}]、saveState（idle/saving/failed/conflict）、canAddMore、saveLabel、demoNote | tappickdate、tappickdose（id）、tapexpand（id）、tapadd、tapremove（id）、tapsave、tapretry、tapreload、tapcancel、fieldchange（id/field/value） |
| `vu-aftercare` | UI-03 接种后观察 | context（onsite/history/public/save-failed）、visitLabel、offline、alerts、common[{title,text}]、products[{id,name,doseLabel,windowLabel,reactions[],careText,sourceLabel}]、unknownNote、sources、canRecordSymptom | tapcall120（仅意图，确认与拨打由接入方）、tapsymptom、tapcopysource（id）、tapclose |
| `vu-region-plan` | UI-04 接种地/方案 | regionLabel、scopeNote、modes[{id,label,selected}]、modeHint、choiceGroups[{id,title,hint,unselected,options[{id,groupId,label,selected}]}]、items[{id,name,note,feeLabel,feeTone,scopeLabel,sourceLabel,lockedLabel,selected}]、examples | tapregion、tapmode（id）、tapchoice（id/groupId）、tapitem（id）、tapexample（id）、tapskip、tappreview |
| `vu-change-preview` | UI-05 变更预览 | title、fromLabel、toLabel、warningText、groups[{key,label,tone,countLabel,items[{id,title,before,after,note}]}]、canConfirm、confirmLabel | tapitem（id）、tapcancel、tapconfirm |
| `vu-detail` | UI-06 详情/纠错 | title、kind（plan/done/family-public）、statusLabel、kindLabel、dates[{label,value}]（个人计划/门诊预约/实种分开）、fields、impacts[]、actions[{id,label,tone}]、confirm{visible,id,title,lines[],confirmLabel,danger} | tapaction（id：add-dose/correct/aftercare/hold/reschedule/void-one/void-all 等由接入方约定）、tapconfirm（id）、tapcancelconfirm |
| `vu-state` | UI-07 状态/空态/成功 | kind、title、text、statusLabel、tone、actionLabel、secondaryLabel | tapaction、tapsecondary |

接入示例（正式页面装配、路由、保存、权限、提醒、时光、医学规则、迁移均由 Codex 负责）：

```json
{ "usingComponents": { "vu-home": "/components/vaccine-ui/vu-home/index" } }
```

```xml
<vu-home model="{{vaccineHome}}" theme="{{theme}}" large-font="{{largeFont}}"
  bind:taprecord="onVaccineIntent" bind:tapday="onVaccineIntent" bind:tapitem="onVaccineIntent" />
```

## 演示入口

- 可点击演示：`demo.html`（浏览器直接打开；支持 `?view=home|register|aftercare|region|preview|detail|states|success&ctx=onsite|history|public|unknown|oral|nasal|failed&w=320|390|440&dark=1&large=1&save=failed|conflict`）。首批流程：月历进入 → 点 6月11日当日两项 → 记录接种（同次两种）→ 保存（模拟）→ 保存成功（模拟，未写入）→ 接种后观察 → 历史回看；另有模拟保存失败重试、仅登记一项、冲突重载、取消确认。
- 临时工程预览：`preview/`。使用前把仓库 `miniprogram/components/vaccine-ui` 复制到 `preview/components/vaccine-ui`，再用微信开发者工具打开 `preview/`（touristappid）。演示入口未写入正式路由，未改 app.json/pages。
- 截图：`screenshots/`（Chrome 无头渲染 demo.html 的 320/390/440 与逐步图；是浏览器渲染证据，不是真机截图）。

## 边界复核

只新增 `miniprogram/components/vaccine-ui/` 与 `docs/vaccine-v3-ui/`。不改 pages、app.json、全局样式、utils、内容库、云函数、存储。医学文案严格引用 V3 清单 5.8（通用卡 + 五联/口服轮状/口服脊灰/鼻喷流感），不自行改医学内容，不启用倒计时。状态有文字不只靠颜色；触控区 ≥88rpx；底部安全区内边距；深浅主题与大字体由入参切换。
