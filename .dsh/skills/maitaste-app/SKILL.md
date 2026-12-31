---
name: maitaste-app
description: Understand and modify the MaiTaste standalone maimai/simai chart preview web app, including its source modules, file:// runtime constraints, asset/config layout, rendering order, judgment-area display, timing defaults, and project workflow. Use when working on MaiTaste application code or configuration.
---

# MaiTaste App

MaiTaste 是一个面向 maimai DX 谱面的赏析、分析与辅助创作工具。当前重点是谱面解析、官方播放器复刻、手序标记和演示；长期方向是建立统一的谱面数据统计、可视化、谱面库检索、人工标记和比赛评分体系。

## 项目定位

- 目标用户：玩家、谱面作者、谱面研究者、比赛评委
- 当前形态：浏览器内独立预览与评阅工具
- 后续能力：位移幅度、路线交叉、出张、各按键物量、配置运用等统计；谱面库筛选；人工标记谱面结构/neta；可解释的比赛打分
- 实现原则：客观统计由规范化谱面数据计算，人工标记与程序指标分开；不修改原始谱面文件

## 长期路线

1. 谱面数据层：建立统一事件模型、指标定义和版本化统计结果
2. 可视化层：在预览中叠加分析图层和检索结果
3. 谱面库：按难度、物量、配置、位移和人工标签检索
4. 人工标记：记录结构、neta、手法等语义信息
5. 评分系统：支持多维度权重、明细输出和比赛比较

README 的 `项目定位 / 长期方向` 是面向用户的概述；具体实现变化时同步更新 README 和本 skill。

## 运行方式

- 入口：`src/chart-preview.html`
- 用 Chrome 或 Edge 直接以 `file://` 打开；没有服务器、构建步骤或 ES Module。
- 页面通过普通 `<script>` 按顺序加载：
  - `src/js/00-core.js`
  - `src/js/10-chart.js`
  - `src/js/20-assets.js`
  - `src/js/25-patterns.js`：配置识别核心与注册表（纯数据计算）
  - `src/js/patterns/interaction.js`：交互识别
  - `src/js/patterns/sweep.js`：双扫识别
  - `src/js/patterns/bullet.js`：子弹识别
  - `src/js/30-render.js`
  - `src/js/40-hand.js`
  - `src/js/50-runtime.js`
  - `src/js/60-settings.js`
  - `src/js/65-danmaku.js`：右侧弹幕区
  - `src/js/70-app.js`
- 各文件共享顶层全局作用域，定义顺序重要。

## 目录约定

- `src/`：网页源码与 HTML
- `assets/skin/`：音符和手的贴图
- `assets/sfx/`：音效
- `assets/intro/`、`assets/fx/`：Intro 和特效素材
- `assets/default-bg.png`：未加载项目时的默认背景
- `.dsh/skills/`：项目 skill；保持在 Git 中
- `reference/`：大型参考资料；被 Git 忽略
- `.local/`：探测脚本、截图、输出和临时文件；被 Git 忽略
- `config.json`：当前项目的自动保存配置；被 Git 忽略
- `config.example.json`：默认配置示例

## 模块职责

- `00-core.js`：尺寸常量、坐标换算、触控区几何、基础工具
- `10-chart.js`：maidata 解析、Note 解析、Slide 路径几何
- `20-assets.js`：资源表、音效池、全局状态、手部设置常量
- `30-render.js`：Slide 对象、事件、SFX、背景/Note/特效/判定区绘制
- `40-hand.js`：手序标记、手部时间线、抬手、朝向、拖尾和小窗
- `50-runtime.js`：谱面加载、音频/时间轴、导出、项目目录和设置数据库
- `60-settings.js`：设置控件应用、配置读取/收集/自动保存
- `70-app.js`：调试 API、初始化和事件绑定

## 项目文件要求

选中的谱面目录必须包含：

- `maidata.txt` 或 `maidata(reviewed).txt`
- `track.mp3`
- `bg.png` 或 `bg.jpg`

若存在 `maidata(reviewed).txt`，优先加载它。程序只写 `maidata(reviewed).txt`，不修改原始 `maidata.txt`。

## 当前重要行为

- **未标记的 note 不进入任何一只手的时间线**；没有“默认右手”规则。
- 全局绘制顺序按谱面时间升序，后出现的内容在更上层。
- 判定区按 A/B/C/D/E 绘制，`showJudgementAreas` 控制显示；手进入某区时点亮。
- 关闭手序标记不影响音符本体；关闭手移动会隐藏手与拖尾。
- 未同时开启「总开关」和「显示手序标记」时进入选择模式：点击 note 切换选中状态（Slide 整条为一体），可多选；至少选中一个时顶部出现合并按钮，回车或点击打开弹窗，填写 simai、标签和是否记录 BPM 后，以 `.maiconf` 文件保存到谱面目录下的 `配置/` 子目录。
- 右侧另有「调试」栏，按可折叠分组放置暂不面向最终用户的调试参数：主画面提示、弹幕区、星星与 Slide、抬手动画。
- 播放时，当前难度识别出的配置会以弹幕形式叠加显示在谱面画面右侧；新弹幕生成的同时，谱面主画面会从下往上弹出半透明的大字提示并淡出（类似 combo 提示）；新弹幕鹅黄色高亮并弹出，随后淡回普通样式；所有弹幕会缓慢上移，新弹幕也会把旧弹幕向上顶，出界或达到停留时长后淡出。弹幕区高度、停留时长和弹幕区宽度可在设置中调整（宽度也可拖动左边缘）并写入配置。
- 进度条支持分段：每段可设标题和颜色，悬停高亮并显示标题气泡；`T` 或分段按钮在当前时间切分（左段保留母段，右段标题为空、使用默认色）；主画面顶部段落标题可点击编辑，空标题以歌曲名作为占位。分段作为评阅信息保存在 `maidata(reviewed).txt` 的 `&segments=` 行（JSON 数组，含 `start`、`title`、`color`），随“保存 maidata(reviewed).txt 到谱面目录”一起写出；不存入 `config.json`。
- 设置变化自动写回当前项目的 `config.json`（约 300ms 防抖）。
- 保存评阅版成功后显示 toast、禁用按钮；再次修改或切换难度后重新启用。
- Touch Hold 的 riser 音效在结束时停止，并播放结束 answer 音效。
- 星头旋转效果当前已取消；Slide 星星仍按路径方向旋转。
- 空闲自动回位当前已取消；手无目标时停在当前位置。
- Slide 箭头间距默认 `0.5`。
- 星星启动偏移默认 `+44ms`；该偏移同时影响星星和手部 Slide 轨道。
- 音效 `slide`、`break_slide` 等按 `nt.t + nt.wait` 调度；`touchHold_riser` 结束时停止。

## 默认配置（与 `config.example.json` 保持同步）

```json
{
  "noteSpeed": 12,
  "audioDelayMs": 85,
  "starStartOffsetMs": 44,
  "slideArrowStep": 0.5,
  "showMarks": true,
  "showSequenceMarks": false,
  "sequenceMarkStyle": "solid",
  "leftColor": "#1fff75",
  "rightColor": "#f92fa5",
  "showHandMovement": true,
  "showJudgementAreas": true,
  "handBounceLiftPct": 100,
  "handBounceHoverPct": 40,
  "handBounceRiseMs": 110,
  "handBounceFloatMs": 80,
  "handBounceStrikeMs": 130,
  "handBounceWindowMs": 450,
  "trailLengthMs": 200,
  "trailWidthPct": 40,
  "trailStyle": "neon",
  "handDisplay": "main",
  "handIconSizePct": 150,
  "handIconTint": false,
  "handMoveLeadMs": 300,
  "wheelForward": "up",
  "danmakuHeightPx": 420,
  "danmakuDurationMs": 4000,
  "danmakuSideWidthPx": 260,
  "stagePopupFontPx": 64,
  "stagePopupDurationMs": 800,
  "stagePopupOffsetX": 460,
  "stagePopupOffsetY": -240,
  "stagePopupSpacingPx": 68,
  "stagePopupOpacity": 0.78,
  "stagePopupColorTop": "#ffffff",
  "stagePopupColorMid": "#ffe36a",
  "stagePopupColorBottom": "#ff9d2e",
  "stagePopupGlowColor": "#ffaa28",
  "settingsOpen": true,
  "markOpen": true,
  "seqMarksOpen": false,
  "handTrailOpen": false
}
```

## 调试

- `window.__simaiPreview` 暴露了 `getNotes()`、`getSlides()`、`getChartData()`、`setTime()`、`loadChartFromText()`、`handPosAt()` 等调试接口。
- probe 脚本通常在 `.local/work/`；截图和视频输出在 `.local/`。
- 不需要为了确认刚完成的改动而反复渲染；用户会验收，除非用户明确要求验证。

手部细节见 `maitaste-hand`，评阅格式见 `maitaste-review`，配置样本与概念见 `maitaste-pattern`，simai 几何见 `simai-chart`，游戏规则（判定区、定数、计分等）见 `maimai-dx-rules`。
