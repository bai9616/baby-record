本轮以 [R4 与 R11 确认记录](../acceptance/r4-r11.md) 为准。业务 11e6f5e，历史待定口径已更新。

# Muse 第二轮复测

分支 codex/r052-muse-r11，业务 4a2490679b37e4bae398a86a478314beeb99fed0。工作树 D:/baby/baby-record/.tj-r11，隔离包 D:/baby/baby-record/.tj-dual-rc-O4YcAb。重新生成和运行步骤见 r11.md，优先本轮。实际 enabled、dual、familyOnly 均为 true，gate 未设置。仅虚构环境。

本轮5项已实现待验证，另2项待 PF 确认。旧118项不重复计数。全量76/76模拟，22 WXML、19 WXSS 编译通过。未签收真机或独立验收。

|编号|变化与操作|本地证据|
|---|---|---|
|R9|没有显式同意的旧会话读取不升级，缺签发时间仅保留有效短期会话。显式登录第60天可续，第90天失效，超限 until 拒绝|cloudfunctions/tinyFamily/account.js、utils/session.js、tests/r052-remember.cjs|
|R3|在家庭验收包直达设置、成长，未登录转我的，未建档转时光。另给补录、备份等资料页增加相同检查|utils/onboarding.js、tests/r052-r11.cjs|
|R5|四种模式看快捷卡，未设置或纯母乳不显示奶粉卡。强制提交奶粉及同次补奶受限，保留历史|pages/record、pages/timeline、utils/feedingPage.js、tests/r052-r11.cjs、.ai/r11-template.cjs|
|R2|逾期未完成的自定义事项置顶，显示已逾期与日期，完成或延后后复查|utils/remind.js、tests/ui-final.cjs、.ai/r11-template.cjs|
|R10|破损队列及有效值与非法值混排时可退出，保留有效请求并去重，联网补撤销|utils/session.js、tests/r052-r11.cjs|
|R11|移除成员是否注销对方账号会话待定，未改。建议撤销本家庭访问并隔离待传，保留对方本人登录|未签收|
|R4|通用句与逐针口径待定，未改，建议先保留通用提示|未签收|

R2、R5、R9 已在修复前复现。复用验收模式与会话队列经验，补记旧会话授权。真机仍需键盘、视觉、捏合、加载速度、离线重连、跨设备撤权与升级。服务端变更未部署。禁止操作生产和在用的 1.0.7。
