# #5 喂养数据与联调交接

本批供独立复审，尚不具备发布条件。业务 31ad2ad4319d5e418aacc52980214719f774e5f9，以 f91e5d73953db31cbeb5f3b21d09245cf1e274a9 为父提交。仅比较这两个提交。main 9c60e40 缺少当前家庭版，未纳入本机 V3 额外提交。未改原工作区和旧包。

## 组件对接

- [分工及接口](https://github.com/bai9616/baby-record/issues/5#issuecomment-8181383240) 和 [事件](https://github.com/bai9616/baby-record/issues/5#issuecomment-8181486633)。页面通过 feeding 和 feedingEdit 传入，onFeeding 接收事件。编辑回传 edit=true、原 id、ts 及全量 items。进行中的计时由组件按 at 与本机当前时间展示增量。仅完成并成功保存才清除。取消添加不变更模式。
- 本机 baby-record-v1 增加可选 feedingV1，以宝宝标识和阶段组成键。存量单档案用 local，家庭按账号和 scope 写入原待传箱。服务端须返回 feedingV1 能力才可新增明细。尚未部署。家庭更正目前限本人，其他成员记录不能在新组件中代改。历史分享和旧只读汇总协议尚需专门核对，不自动迁移。
- 同次亲喂和补奶使用单条 feed。按开始时间归日，间隔取开始时间差。仅统计实际瓶喂毫升。模板需使用 knownMl 或分钟展示纯亲喂日，旧模板尚未适配。业务层可按宝宝 ID 隔离，真实多档案切换、双机冲突、备份恢复全链路与锁屏恢复待验。

## 开发自测与待验

Windows，Node v26.15.1，Asia/Shanghai，虚构数据。设置 NODE_PATH 指向隔离 Playwright，CHROMIUM_PATH 指向 Edge，TINYJAR_OLD 指向 4695b57 的 miniprogram。node scripts/regression.cjs 在业务提交通过 62/62，含 tests/feeding.cjs、care-form、unified-history 和旧包升级。首轮离线渲染误用在线队列已修复。左 8 分钟、暂停 2 分钟、右 6 分钟、同次奶粉 60 ml，另记母乳瓶喂 90 ml，合计 2 次、14 分钟、150 ml。吸奶仅测试排除虚构行，尚未实现 P1。

已核对 main 规则、R-045-家庭共享与填写、缺陷案例库、审核记录与本机交接。当前 V3 基线缺经验脚本，在隔离 main 副本运行 lessons add 和 check，2 条通过。新增经验见 issue5-lessons.patch，尚未同步 main。

Muse 96f4a45 仅为原型。待组件提交后再注册页面 JSON、联合核对引导展示和跳过、存量用户免弹、模板及纯亲喂显示，逐屏比较 1.0.4 操作次数并留截图。P0 联调前暂缓 P1。未做真机、云端部署、合并、微信上传或发布。由独立复审人按业务 SHA 复验，PF 决定真机验收及发布。