# Muse 第四轮复测
codex/r052-muse-r11 · d5cd195bd5403bcd86085a75723a620f27bf1bb9
本地验收目录 D:/baby/baby-record/.tj-dual-rc-2RE3hE，隔离配置 enabled/dual/familyOnly 开，gate 关。只用虚构数据。6 个变更的小程序文件逐字节相符。

1. R5 在 components/feeding/index.wxml 编辑未设、纯母乳非奶粉记录，标签和输入都隐藏。历史奶粉、混合、奶粉都显示。编译树 .ai/r11-template.cjs 五组通过。
2. R11 在 utils/sharedLedger.js、pages/me/accountPage.js 和 account.wxml 核对正常项间插入 null 和缺字段记录，另设整组不可读。正常项同步，异常项原样保留，单笔确认后才放弃，位置变化拒删。重复编号和整组损坏禁止单笔处置。tests/household.cjs 和 household-device.cjs 模拟通过。
3. R2 在 pages/care/care.wxml 和 pages/timeline/timeline.wxml 核对提前七天显示、逾期继续保留，完成不能替代接种登记。一次性待办提前完成到期仍出现，完成后延期按新日期提醒。tests/ui-final.cjs 和 vaccine-plan.cjs 模拟通过，文案静态核对。

本地 node scripts/regression.cjs 76/76，日志 ../.tj-round4.log（相对工作树）。22 WXML、19 WXSS 编译成功。验收配置 r052-r11、family-restart 通过。以上三项已实现待验证。Muse 三路复测、GPT 独立审核、真机双尺寸视觉、捏合、键盘、加载、双机权限同步、断网重试及隔离旧包升级待验。云函数未部署，未合并或上传，不动 1.0.7。
