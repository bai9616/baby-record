# Muse 交接记录

本文件按轮次追加 Muse 每次开发、整改的完整交付信息，保留历史记录，不覆盖旧条目。交接规则见根目录 `AGENTS.md`「交接规则」段。

## 2026-12-20 · 第七轮专项 · R-039-H

- **交付日期**：2026-12-20
- **轮次**：第七轮专项整改（第六轮独立复审 93/100，R-039-G 尚未闭环后继续专项整改）
- **需求及问题编号**：R-039-H（P1，EXIF OffsetTimeOriginal 跨块未补全仍错误自动归档）；关联 R-039-G（XMP 时间跨读取块半截抢占）、R-039-F（照片时区处理顺序依赖）、第 39 项（照片拍摄时间与时区归档）
- **开发分支及业务提交 SHA**：
  - `muse/care-review`：业务提交 `5a41599`（本地提交 `149bdc3`）
  - `muse/storage-review`：业务提交 `cc007790`（本地提交 `4197aa4`）
  - 两分支 `miniprogram/` 业务代码逐字一致（diff 为空）

### 问题原因

EXIF `OffsetTimeOriginal` 字符串跨越分块读取边界且未补全时（4MiB 第二次 `readFile` 失败，或 32MiB 读取上限截断），旧版未记录时区 pending，`finalize` 对 Z 时间按默认北京时间判定，错误自动归档。完整判定应为拍摄当地未来日期，不应自动归档。

### 修改内容

- `miniprogram/utils/photo.js`：EXIF 偏移跨块记录 `pendingOffset`；含偏移的 TIFF/EXIF 目录本身跨块（条目数合理）记录 `pendingTiff`/`pendingExif`，完整读取后解除 pending。
- 时区 pending 未补全时，`finalize` 禁止 Z 时间按默认北京时间判定，保留原始时间；`inspect` 的 `auto`、`ready` 均为 `false`，提示「拍摄时区信息不完整，请手选日期确认」，`tzOffset` 不冒充 `+08:00`。
- 未补全的更高优先级原始值同样降为手动确认，不再仅提示异常却仍自动归档。
- 明确偏移与墙钟时间不依赖 EXIF 偏移，不受影响；保持分块读取与 32MiB 上限，未无条件读取整个大文件。
- `tests/batch.cjs` 改为冻结时钟（2026-12-19 中午）确定性测试，断言不降低，跨零点不再失败。

### 涉及文件

- `miniprogram/utils/photo.js`
- `tests/r039g-review.cjs`（新增 R-039-H 永久回归段，两分支同文件）
- `tests/batch.cjs`（冻结时钟）
- `docs/第六轮整改交接.md`（新增 R-039-H 专项段）
- 本交接记录与 `AGENTS.md` 交接规则为其后文档提交登记，不改业务代码

### 旧版复现证据

固定 `today=2026-06-01`，XMP `DateTimeOriginal=2026-06-01T15:30:00Z`、EXIF `+09:00`，沿用 `tests/r039g-review.cjs` 的 `tiffOffset` 放置于 `boundary-47` 使偏移字符串跨界：

1. `boundary=4MiB`、第二次 `readFile` 失败：旧版返回 `2026-06-01 23:30`、`+08:00`、`auto=true`、`ready=true`。
2. `boundary=32MiB`、文件实际长度超过上限：旧版同样返回 `23:30`、`+08:00`、`auto/ready=true`。
3. 完整 `readMeta`（`+09:00`）判定拍摄当地 `6月2日00:30` 为未来日期，不应自动归档。

### 修复后验证证据

`tests/r039g-review.cjs` R-039-H 段（两分支同文件，实际调用业务函数）：

- 读失败场景：`date`/`time`/`tzOffset` 均空、`auto/ready=false`、`rawTime` 完整保留，报告含手动确认与读取失败提示。
- 超上限场景：同上，报告含手动确认与「只检查了部分文件」。
- 正常跨块补全对照：A 按 `+09:00` 判定未来不自动归档；B `16:30Z`、`-05:00` 补全后归档 `6月1日11:30` 自动。
- 明确偏移对照：EXIF 偏移未补全也不误拦。
- 原有 R-039-F/G 断言全部保留。

### 自动化测试路径、运行环境及结果

- 测试路径：`tests/r039g-review.cjs`（R-039-H 段）、`tests/batch.cjs`（冻结时钟，Asia/Shanghai/UTC/America/New_York 三时区均通过）；统一回归入口 `node scripts/regression.cjs`。
- 运行环境：本机 Node，Asia/Shanghai。
- 结果：care **17/18**、storage **15/16**、本地组合（测试并集）**19/20**。

### 未通过、未验证、已知问题及遗留风险

- 未通过：`journey-layout` 本机缺 playwright 未运行，不计通过（GPT 环境此前 10/10）。
- 已知问题：D-60 保留失败用例与 `knownFail`，仅方案、未实施删除，不计通过。
- 未验证：真机 HEIC/海外时区原图三入口（相册/聊天/文件）待真机验；专项通过后优先转入真机验收。
- 遗留风险：合并、上传、发布与 D-60 实施均待 PF 决定；未迁移、未清理历史照片。

### 需要 Codex 重点复审的内容

1. 独立复跑两分支及组合回归，并至少补查一条未覆盖边界。
2. EXIF 偏移/目录跨块 pending 在读失败、超上限、正常补全三种情况下的 `auto`/`ready`/`rawTime`/`tzOffset` 判定。
3. `finalize` 的 `invalid` 与 `inspect` 自动归档条件是否一致，是否存在仅提示异常却仍自动归档的路径。
4. 明确偏移、墙钟时间是否被 pending 误拦；分块读取与 32MiB 上限是否保持。
5. `tests/batch.cjs` 冻结时钟后断言未降低。
6. 结论区分模拟通过、待真机、已知失败。

### 合并、上传及发布

- 是否合并：未合并 `main`。
- 是否上传：未上传微信。
- 是否发布：未发布。
