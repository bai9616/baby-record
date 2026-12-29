# 截图说明

本目录 PNG 为 PIL 静态渲染图（按 demo.html 内容与 R-034 色值绘制，320/390/440 与逐步序列），**不是浏览器截图、不是真机截图**。本机 Chrome 无头渲染被策略拦截（Hatch WebGL domain policy），故用静态渲染等价呈现布局与文案；可点击行为以 demo.html 为准，键盘遮挡/安全区/真机手感未验。

文件：home-320.png、home-390.png、home-440.png、step1-calendar.png、step2-register-two.png、step3-save-failed.png、step4-success-sim.png、step5-aftercare.png、step6-history.png、region-plan.png、change-preview.png、states-dark-large.png。

注：GitHub 连接器 snapshot 推送仅支持 UTF-8 文本，PNG 二进制无法随本次推送进入仓库；PNG 随交付报告本地提供，仓库内保留本说明与 demo.html 复现入口（?view=&w=&dark=&large= 参数见上级 README）。

## 2026-12-29 复审整改：真实运行截图矩阵

按 Issue #4 最新复审（评论 8172609360）补交。以下 PNG 为 Playwright-core + Chromium **真实渲染 demo.html 并实际交互后截图**（虚构数据），不是 PIL 静态图、不是微信真机截图；模拟保存未接入，不算真实保存。复现：`node docs/vaccine-v3-ui/qa/shots.cjs <输出目录>`（需 playwright-core，CHROME_PATH 指定 Chromium）。

矩阵（15 张）：matrix-home-320/390/440、matrix-home-large-390（放大字体）、matrix-register-large-320、matrix-register-single-390（单剂快捷）、matrix-register-two-390/320（同次两种）、matrix-save-failed-390（保存失败，已改输入保留）、matrix-history-390（历史回看）、matrix-detail-390、matrix-family-readonly-390（只读家庭）、matrix-public-nologin-390（无登录入口）、matrix-keyboard-sim-390（模拟键盘占位，真机键盘遮挡待验）、matrix-safe-area-sim-390（安全区示意，真机 env() 待验）。

本轮一并修复：月历标题「2026年6月」在 390/320 宽度折行（demo 与 vu-home 组件 cal-nav 标题不折行、按钮定宽，不加操作步骤）；demo 保存失败重渲染丢失已改输入（同字段数时保留输入值）。

PNG 二进制仍无法经连接器 snapshot 进入仓库，随交付本地提供；仓库内保留复现脚本 qa/shots.cjs 与本说明。
