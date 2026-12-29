# R-052 第三批 P1 Muse 前端 UI 交接

基线 5d935cd（分支 muse/r052-p1-ui 建自 codex/r047-feeding 9531f02，相对 5d935cd 仅文档登记）。
未合并 main、未上传微信、未发布、未改版本号，只用虚构数据。

## 变更文件（仅 UI 范围）
- 新增 `miniprogram/components/stage-tools/index.{js,wxml,wxss,json}`（tj-stage-tools）
- `miniprogram/pages/timeline/timeline.wxml`：tj-feeding 后挂 tj-stage-tools variant=record
- `miniprogram/pages/settings/settings.wxml`：tj-feeding 后挂 tj-stage-tools variant=settings
- 本交接文档

未改：页面 JS/JSON、utils、测试、云函数。页面 JSON 注册 tj-stage-tools、stageTools/stageError/stageSaved/onStage 数据与持久化归 Codex。

## 接口对接（按 Issue #5 Codex 契约帖）
- tools={day,entries:[{id,label,enabled}],pump:{count,leftMl,rightMl,totalMl,minutes,rows},vaccine:{configured,region,mode}}；error/saved 属性
- triggerEvent('stage', detail)：savePump{id 稳定表单ID,ts,leftMl,rightMl,minutes}、entries{entries:[{id,enabled}]}（按传入顺序）、vaccine{}
- 记录页按 entries 顺序只展示已启用入口；吸奶卡标明「仅个人可见 · 不计宝宝奶量」，今日个人汇总与明细行；填写左右 ml/时间/时长/合计，失败保留输入与同一 id 重试，saved 关表单
- 疫苗卡：已配置显示地区与「沿用已选省份和方案，不重复询问」，点击发 vaccine 直达原计划；未配置提示去设置
- 设置页入口管理：上移/下移/启用关闭，文案说明不按年龄自动隐藏、关闭可重开；原快捷卡拖动与顺序未动

## 自测（分开写）
- 模拟：组件 harness 事件断言通过（savePump 左右/时长/稳定 id、重试同 id、saved 关表单、entries 关闭与排序、vaccine 事件）。
- 回归/lessons：见 Issue 回帖（基线克隆运行结果）。
- 实际运行：无微信开发者工具，未截图；可点击原型沿用首批（虚构数据）。
- 真机：未验（键盘大字、宽度、双机家庭模式不写家庭库的数据层、真实升级）。

## 待补经验（未登记，交 Codex 同步）
R-052-吸奶与入口UI；场景：新增个人吸奶与疫苗入口；经验：吸奶入口与宝宝喂养入口分开并标明仅个人可见/不计奶量，入口管理只做加法不按年龄隐藏，已配置疫苗不重复询问；验收：吸奶 120 ml 时宝宝喂养次数/已知奶量/间隔不变，关闭入口后设置页可重开；证据：本交接与组件 harness，模拟通过，真机待验。
