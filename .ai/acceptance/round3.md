# Muse 三路复测

业务 83fc607a4672617eeabcb0966eb45db1561e2bcf，分支 codex/r052-muse-r11。目录 D:/baby/baby-record/.tj-r11。隔离验收包 D:/baby/baby-record/.tj-dual-rc-ffGPjU，模式 enabled、dual、familyOnly 均 true，仅虚构测试环境。15 个小程序变更文件已逐一比对。五项已实现待验证，未独立签收。

1. R5 未设模式补录奶粉、纯母乳把亲喂改奶粉均拒绝。原奶粉允许更正。按原决策保留水奶历史和奶量统计，未设及纯母乳隐藏新增水奶，草稿回填核对模式。核查 utils/feeding.js、feedingPage.js、pages/record 和 timeline，测试 r052-r11.cjs、r052-family.cjs、.ai/r11-template.cjs。
2. R11 我的→处理本人待传，旧授权逐笔确认放弃，取消保留。重加不复用旧授权，保留历史记录。见 pages/me/accountPage.js、household-device.cjs、household.cjs。
3. R2 完成再延期，到新日期再次出现；普通及 V3 计划超七天保留逾期，未来仍限七天。见 utils/remind.js、ui-final.cjs、care-b3.cjs、vaccine-plan.cjs。
4. R4 时光日历图例改为接种当天。仅标实际接种日，沿用通用句。见 journey.wxml、journeyMonth.js 和编译模板断言。
5. R10 存储读写删除都抛错时立即结束当前登录，内存重试退出，恢复后清理原会话，不误清新会话。见 session.js、accountPage.js、r052-r11.cjs。存储及网络同时不可用期间若退出进程，内存队列无法跨重启保证撤销，需恢复联网确认。

回归首轮70/76，修复原记录已删的错误提示优先级；旧测试显式设置奶粉模式并保留重复提交、重试等断言，更新超过7天疫苗的预期。最终76/76模拟通过，wcc 22、wcsc 19。候选运行 tests/r052-r11.cjs、family-restart.cjs，另跑 .ai/check14.cjs、.ai/r11-template.cjs。真机待验包括双机移除和重入、离线退出与重启、视觉、键盘、捏合和加载速度。未上线、上传、推送、合并或操作在用版本。
