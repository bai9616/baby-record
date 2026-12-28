# 小陶罐疫苗开发包｜本地检查

从解压后的根目录执行。本文档与开发清单配套，使用 Node.js 20 或更高版本，无需联网、微信权限或安装第三方 Node 依赖。仅用虚构记录。建议先在空目录解压，不把 QA 目录、来源手册和整份开发文档放进小程序包。

## 1　先验证交付资料

```bash
node qa/check.cjs
```

检查全国表、31 份省表、路线、别名、旧键、产品与观察卡、引用可达的内部编号、静态链接文字、样例记录的关键关联、无损打包、56 个验收编号和 72 组向量。检查来源链接是否出现在交付资料中，不测试网络可用性，也不验证医疗结论。参考计算位于测试代码内，不得拿来替代新业务测试。

## 2　复现 1.0.6

将自己的 1.0.6 基线检出目录作为参数。脚本仅加载原模块，以内存模拟微信存储、确认弹窗和写入失败。请在可信的本地检出运行。无需录入身份证、儿童信息或接种证。

```bash
TZ=Asia/Shanghai node qa/probe-106.cjs /path/to/baby-record
```

固定提交 `c93d048b6444319578134b43258f7e6fc17bc81e`。对照 `baseline-106.json` 和清单第 4 章。P05 显示旧式计划改期异常是预期复现结果。错误字符串在不同 Node 版本可能有差异。P06 直接调用处理函数。P14 并未删除新加的自定义项。P17 是无照片备份。脚本没有重现真实小程序渲染、跨设备时序或云端授权。

## 3　接入后续开发

```bash
node qa/check.cjs --adapter /path/to/your-vaccine-adapter.cjs
```

开发在自己的测试目录编写 CommonJS 适配器，导出一个函数。签名是 `module.exports = async (op, input) => result`。根据 op 调用新实现并把结果转为下表的纯数据格式。程序只传操作名和输入。不得在适配器中读取 expected 或调用参考函数。检查器支持同步返回值和 Promise，任何不匹配都会列出编号并返回非零退出码。

|操作名|输入和期望输出|
|---|---|
|plusMonths、plusWeeks|原始日期和月数或周数，返回 YYYY-MM-DD。|
|canRecordDate|生日、测试今天和候选日期，返回是否允许新录这一日期。只测日期校验。|
|countNational06|选择完整乙脑、甲肝路线后，统计全国出生至 6 岁常规参考行数。|
|tableMonth|按省级代码、模板 ID 返回参考月龄，没这条返回 null。只测表内容，不判断资格。|
|intervalWindow|前剂有效实种日期加明确间隔，返回起止日期二元数组。无前剂或仅最小间隔返回 null。|
|reminder|测试已开启提醒、没有屏蔽的计划。返回 todo、review、none。这里只检查期限派生值，单独的待核问题不纳入。|
|overlap|返回两品种交集标签的升序数组，供提示用。关联是否成立另验。|
|checkLiveSpacing|返回是否触发不同注射类减毒活疫苗的这一条间隔提示。|
|legacyProductHint|返回旧键的候选产品或 null。不得用作已完成证明。|
|cardGroups|按已确认实种产品顺序返回去重卡片键。“?” 指产品未能确认，输出 commonOnly。紧急提示顺序和展示另测。|
|showSiteCard|是否应首次展示现场卡。site 代表本次明确刚在现场接种并新增实种。|

这 72 组聚焦纯函数和边界，不能覆盖页面、迁移、存储失败、备份、权限和医学内容。第 6 章全部 56 条需另行取证。业务接入后，先用故意算错的临时适配器确认检查器能报错，再跑真实适配器。

## 4　个人库格式检查

`vaccine-ledger.schema.json` 遵循 JSON Schema Draft 2020-12，按项目的测试工具开启日期 format 校验。`fixture-ledger.json` 仅为子树，父档案使用虚构生日 2026-04-01，测试当天为 2026-06-11。样例中的 lastOp 是示例操作摘要，不能用于重放真实请求。

若已有 Python 的 jsonschema 包，可在解压目录额外执行以下结构校验。业务约束仍按清单检查。

```python
from pathlib import Path
import json
from jsonschema import Draft202012Validator, FormatChecker

def read(name):
    return json.loads((Path("qa") / name).read_text(encoding="utf-8"))

schema = read("vaccine-ledger.schema.json")
Draft202012Validator.check_schema(schema)
validator = Draft202012Validator(schema, format_checker=FormatChecker())
validator.validate(read("fixture-ledger.json"))
print("示例结构通过")
```

## 5　静态资料去重

```bash
node qa/pack.cjs ./vaccine-assets.v1.json
```

输出路径必须尚不存在，避免误覆盖。静态资料按整行相同才去重，来源、条件或月龄不同均分别保留。文件包含 packFormat、common、rows、nationalRefs、regions。未选省只解析 nationalRefs，选省只解析对应地区的 doseRefs，均用下标取 rows。不要修改共用行或按行号绑定个人记录，行号会随版本变化。`pack.cjs` 在写出前逐字段还原检查，供构建机使用。发布前依然需要复核适用范围和来源。

## 6　提交证据

在交接文档填写下表。附复现输入与屏幕录像时只用合成记录，禁止粘贴真实健康内容、家庭标识和令牌。

|用例|代码版本|设备或模式|输入|预期|实际|证据|结论与剩余风险|
|---|---|---|---|---|---|---|---|
|示例用例|待填|待填|待填|待填|待填|待填|未验|
