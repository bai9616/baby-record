# R-052 | 1.1.1 微信测试候选，2027-01-02
Codex 经手。GitHub main 2fb3508c81929a7c7897695f66a1af808276a88a、业务基线 codex/today-0102 b0628a0b05256f97661fd75f1063e7ff2c759250、Muse 0525ff0a66cd4ff9016db732177289dc6e7bb22e。以上午合并版为准。仅本次 PF 同意自测通过后上传微信测试版，保留联网核验，独立审核在正式发布前完成。不授权合并、部署、提审或上线。

第4项未完成，本次不处理。后续先出区分本机和云端的数据方案。设置、档案、喂养方式写入、云函数均沿用业务基线，不自动上传历史。其余13项待验证，已完成0项。
|编号|状态|实现位置与真机步骤|
|---|---|---|
|1|待验证|app.js、resumeFamily、familyReadCache。冷启动先核验，检查姓名、首帧、空提示和慢网恢复。授权前不展示家庭记录。|
|2|待验证|journey、timeline、me。连续切换，检查重影、旧提示和只读撤权，仍需权限请求。|
|3|待验证|quickOrder、timeline。普通滑动不重排，长按把手排序，检查首笔保存。|
|5|待验证|supplementClient、supplements、timeline/supp。无计划、隔天纠正、单独剂量、吃与撤销、删除保留历史，查看汇总、日卡与日历。|
|6|待验证|timeline.wxml。待办整行点按折叠，在汇总前。|
|7|待验证|timeline.wxss。与 b28cd8ff 的原单排对比，双宽 402 和 440 模拟总高分别为 96 和 106 像素，包含行距。|
|8|待验证|carePlot、timeline。按天切图、睡眠轴、混合尿布、水与奶、同类补剂换剂量。|
|9|待验证|me/accountPage。核对家庭称呼与账号尾号、图标、成长单入口。|
|10|待验证|stagePage、timeline。今天共睡和这一觉，私人入口仍受归属保护。|
|11|待验证|journey、timeline、insights。图标次序、明细圆钮、删除撤销、常用奶量及自定义顺序。|
|12|待验证|journey/album、pastView、sharedLedger。翻过空页后保留新旧记录，核对日期范围和历史共享批次。原机 12 月 28 日断点实际原因未证实，未读取真实数据，不清缓存。|
|13|待验证|session、resumeFamily、accountPage。已有有效会话直接恢复，新登录默认长期，测试重开及退出撤销。旧失效会话需重新认证。|
|14|待验证|journey、timeline、me。检查欢迎、首次登录、邀请提示。|

开发证据见 tests/morning14.cjs、today-0102.cjs、today-0102-layout.js、release110.cjs、family-restart.cjs。已复用异步启动、旧会话授权及弹窗入口经验，补录跨页保留与路径核验经验。模拟不代表独立签收或真机通过。
