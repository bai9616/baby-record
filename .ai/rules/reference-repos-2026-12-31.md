# 设计知识储备：20 个 GitHub 仓库（2026-12-31 学完存档）

来源：PF 转发 X 帖子（Diko @Diko6677）清单，20 个链接已逐个打开核实仓库名、技术栈与许可证（2026-12-31）。PF 指示：全部写下来做知识储备，后续可能用到。
用法：以后遇到对应场景，先查本表「触发场景」再决定用不用；用之前复核仓库现状（星标/维护状态会变）。小陶罐小程序本身不整包引入任何一个，只提炼规则进 `.ai/rules/ui.md` 第 9 节。

## 按场景速查

| 以后要做的事 | 先看哪几个 |
|---|---|
| 小陶罐页面动效、弹窗、收缩展开手感 | 4 motion-skills（只取两条）、14 Morphicons（思路） |
| 小陶罐配色、夜间模式、次级文字灰阶 | 11 Flexoki、10 Spectral.js（离线算色） |
| 做官网/落地页/宣传页（网页） | 5 scroll-craft、2 SmoothUI、1 UI Layouts、12 Pattern Craft、3 Canvas UI、15 ThreeUI |
| 做宣传视频/讲解动画/短视频 | 6 animate、4 motion-skills、16 CozyClay（3D 分镜） |
| 做 3D 场景/可探索可视化 | 17 3dviz-pro-max、16 CozyClay、15 ThreeUI、3 Canvas UI |
| App 上架截图（iOS/Android） | 19 App Store Screenshots |
| 拿到 Figma 设计稿要转代码 | 20 Figma to Code |
| 选字体（网页/海报/终端/代码） | 8 Mona Sans、7 Maple Mono（含中文）、9 Departure Mono（像素风） |
| 空状态插画/海报表情素材 | 13 Fluent Emoji |
| 快速出多版设计稿对比 | 18 Superdesign（注意旧版已停维护） |

---

## 1. UI Layouts — ui-layouts/uilayouts（MIT）
- 是什么：React 动画组件/区块库，Tailwind + Framer Motion，含时间线动画、图片揭示、抽屉、标签页等，复制粘贴式使用。
- 将来用：做网页版/官网时挑组件手感；给小陶罐只看交互灵感（抽屉、数字滚动），代码进不了 WXML。
- 限制：大量光效/粒子/鼠标轨迹属去 AI 味禁用项，搬运前先过 17 条原则。

## 2. SmoothUI — educlopez/smoothui（MIT）
- 是什么：React + Tailwind + shadcn/ui + Motion 的丝滑组件库，有 CLI 和 shadcn registry、MCP 支持，含 Dynamic Island、流体变形、可扩展卡片等。
- 将来用：网页项目直接装组件；学它的展开/收起、浮动输入框动效参数。
- 限制：同上，React 生态，小程序只能借鉴参数与节奏。

## 3. Canvas UI — DavidHDev/canvas-ui（MIT + Commons Clause：可商用、不可卖库本身）
- 是什么：38 个 Canvas/WebGL/WebGPU 特效组件（液体、玻璃、火焰、粒子、故障风等），真实 HTML 叠加 GPU 特效，支持 React/Vue/Svelte/原生，shadcn 方式复制源码。
- 将来用：宣传页/活动页要一个记忆点特效时；海报级视觉实验。
- 限制：完整效果依赖 Chrome 157 的 HTML-in-Canvas，其他浏览器降级；小程序不可用；特效易显 AI 味，只用一处。

## 4. motion-skills — iart-ai/motion-skills（MIT）
- 是什么：56 个教 AI 做动效/视频的技能，19 个包（短视频、讲解、数据动画、WebGL、Manim 等），可 `npx skills add iart-ai/motion-skills` 安装。
- 将来用：①小陶罐只取 animation-principles（缓动/时长）和 motion-art-direction（动效语言一致）两条，已提炼进规则；②以后做宣传视频/数据动画时整包考虑。
- 限制：多数技能面向视频而非产品 UI；安装前先挑包，不要全装。

## 5. scroll-craft — nateherkai/scroll-craft（MIT）
- 是什么：给 Codex/Claude Code 的沉浸式滚动网站技能，含设计标准、禁用清单、间距/字号/配色地板规则、浏览器逐屏自检（死滚动、对比度实测、截图联系表）。
- 将来用：①方法层已借：禁用清单、标题上方留白大于下方、次级文字带色调不纯灰、交付前逐屏截图自检；②真做官网/落地页时可整套启用。
- 限制：本体是落地页滚动叙事，不适合记录工具；它反对奶油色系，与小陶罐暖纸方向冲突，只取方法不取配色立场。

## 6. animate — cth9191/animate（MIT）
- 是什么：Claude Code 程序化动画技能：单文件 Canvas 短视频，7 种内置风格（剪纸、水墨排线、Riso、素描本、数学、像素、等距），可按参考图定制风格，音乐节拍对齐，导出 MP4，多尺寸（9:16/1:1/4:5/16:9）。流程先审故事、再审画面、再审分镜才开做。
- 将来用：小陶罐宣传短片、功能讲解动画、公众号/小红书视频素材；「先审便宜的三样再花时间做」的流程也可借到其他创作任务。
- 限制：需 Node 18+、Playwright、ffmpeg；配音走 ElevenLabs 或自备录音。

## 7. Maple Mono — subframe7536/maple-font（OFL-1.1）
- 是什么：圆角等宽字体，带连字、Nerd Font 图标、可变字重，**含简体中文且中英 2:1 对齐**，可自定义构建。
- 将来用：PF 自己的编辑器/终端字体；网页里代码/数字展示；海报上需要等宽中文时。
- 限制：小程序嵌字体涨包体积，正文仍走系统字体；中文默认字距偏宽。

## 8. Mona Sans — github/mona-sans（OFL-1.1）
- 是什么：GitHub 官方可变字体，字重/字宽/斜体/光学尺寸四轴，含等宽版，西文。
- 将来用：官网/英文海报/宣传页西文标题与正文，一个文件多字重。
- 限制：无中文，中文页面只能作西文搭配；小程序不嵌。

## 9. Departure Mono — rektdeckard/departure-mono（字体 OFL / 站点 MIT）
- 是什么：像素风等宽字体，90 年代终端/科幻感，11px 整数倍最清晰，西文。
- 将来用：科技感海报、游戏/复古风宣传图、视频字幕点缀。
- 限制：无中文；与小陶罐家人气质冲突，只作特殊风格素材。

## 10. Spectral.js — rvanwijnen/spectral.js（MIT）
- 是什么：颜料式混色库（Kubelka-Munk 模型），混色像真实颜料而非 RGB 平均，可生成色板/渐变，带 OKLab/OKLCh。
- 将来用：离线算色工具——调六阶段色、趋势图配色、海报配色时算和谐中间色，算完色值写进规范。
- 限制：不进小程序包；渐变产物仍受去 AI 味规则约束。

## 11. Flexoki — kepano/flexoki（MIT）
- 是什么：暖纸+墨色配色体系（paper #FFFCF0 起整套明暗阶梯和八色扩展色板），为阅读写作设计，有 CSS/Tailwind/Figma 等移植。
- 将来用：小陶罐夜间模式、低亮夜奶、次级文字/分割线暖灰阶梯的对照校准；以后做阅读类页面直接参考。
- 限制：不整体换色板，不动已定陶土红 #A44230 与近白暖纸 #FDFBF7。

## 12. Pattern Craft — megh-bari/pattern-craft（MIT）
- 是什么：100+ 背景图案/渐变 CSS 片段（网格、圆点、光晕等），React/JSX + Tailwind 形式复制。
- 将来用：宣传页/海报背景纹理；需要极淡纸纹/网格时挑最克制的。
- 限制：不提供纯 HTML/CSS 版；渐变光晕类正是 AI 味来源，小陶罐页面禁用，只作宣传素材。

## 13. Fluent Emoji — microsoft/fluentui-emoji（MIT）
- 是什么：微软 3D/扁平表情素材全集。
- 将来用：空状态插画、分享海报、宣传图里的表情元素。
- 限制：功能图标禁用 emoji 的规则不变；引入前先看与彩色图标套风格是否打架，只挑单个素材不整包。

## 14. Morphicons — guillermolg00/morphicons（MIT，约 7KB gzip）
- 是什么：任意 SVG 图标弹簧物理变形为另一个（Lucide/Tabler 等线条图标、也支持填充），零依赖，有 React/Vue/Svelte/原生版。
- 将来用：辅助图标状态变形思路——月亮↔太阳（夜间模式）、展开↔收起、播放↔暂停；网页项目可直接用库。
- 限制：线条图标体系与已定彩色图标套冲突，不换图标；小程序里真要用只手写一两个路径动画并先出预览。

## 15. ThreeUI — MengTo/threeui（社区版 MIT，Pro 版付费）
- 是什么：Three.js 交互组件目录，社区版 50 个组件完整源码免费，React 包 `@designcodeio/threeui`；Pro/Beta 组件不在开源版。
- 将来用：官网/宣传页 3D 主视觉、产品展示背景。
- 限制：注意免费与付费边界，别把 Pro 组件当开源用；小程序不可用。

## 16. CozyClay — HaD0Yun/CozyClay（AGPL-3.0）
- 是什么：给 AI 用的 Three.js 3D 编辑器，内置 MCP：让 Claude Code/Codex 写场景文件，人可手动摆角色、定机位和剪辑，导出视频/深度图给视频模型做参考。桌面版是独立付费产品。
- 将来用：做 3D 分镜/预演、给 AI 视频定机位、宣传片场景搭建。
- 限制：AGPL 许可证，商用集成前先看条款；需 Node 22.19+ 和 Chromium；场景代码在浏览器运行，只开可信文件。

## 17. 3dviz-pro-max — viettranx/3dviz-pro-max（MIT）
- 是什么：3D 可视化 Agent 技能，223 个配方、440 条知识记录、22 个已验证套件，Three.js/Blender，强调先定美术方向、渲染后截帧自检、事实类内容要有来源。
- 将来用：可探索的 3D 场景、数据/知识可视化、产品结构展示；「渲染完自己看帧再汇报」的方法可借到所有视觉交付。
- 限制：技能包体积大，整文件夹复制不要只拿 SKILL.md；与小陶罐当前阶段无关。

## 18. Superdesign — superdesigndev/superdesign（许可证 Other）
- 是什么：开源 AI 产品设计智能体（IDE 扩展），一句话生成多版 UI 稿/线框图。**仓库已声明旧扩展不再维护，产品转网页版 superdesign.dev，另有设计技能版。**
- 将来用：快速出多版设计稿对比时可试网页版/技能版。
- 限制：不要装旧扩展；与我们 .ai 需求/验收机制重复，生成稿必须过 17 条原则和验收表，不能直接当定稿。

## 19. App Store Screenshots — ParthJadhav/app-store-screenshots（MIT）
- 是什么：AI 技能，生成 Next.js 截图编辑器：真实设备框、跨图连贯画布、文案库、多语言、按 App Store/Google Play 尺寸一键导出整包。
- 将来用：小陶罐若做 iOS/Android 版上架截图；也可借它做小程序宣传图/公众号配图的连贯长图排版。
- 限制：需自备真实截图；导出尺寸以商店当时要求为准，用前复核。

## 20. Figma to Code — bernaferrari/FigmaToCode（GPL-3.0）
- 是什么：Figma 插件，把图层转成 HTML/React/Svelte/Tailwind/Flutter/SwiftUI/Jetpack Compose，支持响应式多画板、颜色变量、Copy for AI，转换在本地完成不上传。
- 将来用：将来拿到 Figma 设计稿（外包/合作方）时转起始代码；做 iOS 版时 SwiftUI 起步。
- 限制：只转布局外观，不带行为/数据/无障碍，需人工补；GPL 许可证注意；转出代码必须逐项对验收表，防漏项（这次 GPT 漏项的教训）。

---

## 已提炼进小陶罐规则的（2026-12-31）
1. 动效统一档位：弹窗/收缩/捏合/阶段切换共用时长与缓动，不各写各的（源 4）。
2. 次级文字与分割线用带暖色调的灰阶，不用纯灰；夜间阶梯对照 Flexoki 校准（源 5、11）。
3. 交付前逐屏截图自检：死滚动、文字对比度、标题留白节奏（源 5、17）。
4. 辅助图标状态变形只作思路，彩色图标套不变；真做先出预览（源 14）。
5. 禁整包引入：React 组件库、WebGL/3D、渐变背景、emoji 功能图标、嵌字体，一律不进小程序（源 1、2、3、7、8、9、12、13、15）。
