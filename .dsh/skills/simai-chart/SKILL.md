---
name: simai-chart
description: Understand simai (maimai chart) syntax, parse maidata.txt, validate simai notes, draw slide trajectories/stars accurately with MajdataPlay geometry, or render simai charts to SVG/images/video. Use when working with simai text, maidata.txt, slide path geometry, note skins, or MajdataPlay chart rendering.
---

# simai-chart

本 skill 固定本项目对 simai 和 Slide 绘制的理解，避免每次重新推导。

MaiTaste 网页源码、资源路径和可视化行为见 `maitaste-app`；手部动画和手标记见 `maitaste-hand`；评阅格式见 `maitaste-review`；判定区、定数、计分等游戏规则见 `maimai-dx-rules`。

## 先读哪些文件

按需读取，不要一次全读：
- 语法速查：`.dsh/skills/simai-chart/references/simai-syntax.md`
- MajdataPlay 几何/渲染公式：`.dsh/skills/simai-chart/references/majdataplay-geometry.md`
- 工作区已有演示：
  - `.local/output/simai-syntax.html`（语法 + Slide 形状）
  - `.local/output/slide-answers.html`（35 题矢量答案，含完整 JS 几何实现）
  - `.local/work/render_preview2.py`（可运行的 MajdataPlay 音符渲染参考实现，已复制到 `scripts/reference_renderer.py`）
  - `.local/output/slide-questions.md`（用于自测的题目）
- 权威来源：
  - `reference/simai-docs/simai語の譜面書式 - simai [simulator of maimai] - atwiki（アットウィキ）.html`（官方 simai 语法）
  - `reference/star-shapes/`（形状演示图）
  - `assets/skin/`（项目统一使用的素材：`star.png`、`slide.png`、`wifi_0..10.png` 等）
  - `reference/MajdataPlay/MajdataPlay/Assets/Scripts/Scenes/Game/Misc/Parsing/` 和 `Assets/Prefabs/Game/`（真实几何与 prefab）

## 核心规则（必须记住）

### 文件与时间轴
- `maidata.txt`：`&key=value` 行；`&inote_N` 正文可跨多行，遇到下一个 `&` 或谱面结束符 `E`。
- `E` 是结束符；`E1..E8` 是 E 组触控区，不能当结束符。
- `&first` 是谱面时间 0 对应的音频秒数。
- `,` 是时间格；`(BPM)` 设速度；`{n}` 使每格 = `(60/BPM) × 4/n` 秒；`{#sec}` 直接指定每格秒数。
- BPM 与 `{n}` 可随时变化，可写小数。
- `(BPM)` / `{n}` / `{#sec}` 在出现位置修改**之后**逗号格使用的 slot，不会回溯修改已经确定的两 note 间隔。例：`{32}A,B,{8}C` 中 B 与 C 的间隔仍由 `{32}` 决定，`{8}` 只影响 C 之后的逗号格。

### 音符
- Tap `1,`；Break `1b,`；EX `1x,`（b/x/h/$/@ 顺序一般不限）。
- Hold `1h[4:1],`；短 Hold `1h,` 内部按 `[1280:1]`。`[#5.678]` 为绝对秒；`[150#2:1]` 指定 BPM。
- Touch：`B1,`、`D4,`、`C,`（`C1`/`C2` 等价于 `C`）；A/B/C/D/E 共 34 区；`f` 为花火；TouchHold `Ch[4:3],`、`B1hf[...]`。
- EACH：`/` 连接任意音符；纯 TAP 可简写 `12,`；反引号 ``1`2,`` 为伪 EACH（后者依次晚 0.001s）。
- 特殊：`1$,` 强制星形；`1$$,` 旋转星；`1@-5[8:1],` 星头改普通 TAP；`1?-5[2:1],` / `1!-5[2:1],` 无星头 slide。

### Slide
- 形式：`起点 + 形状 + 终点 + [时值]`；`V` 为 `起点V经过键终点`（如 `1V35`）。
- 全部形状：`-` `>` `<` `^` `v` `p` `q` `pp` `qq` `s` `z` `V` `w`。
- 同起点多押：`1-4[4:3]*-6[8:5],`；连接：`1-4q7-2[1:2],`。
- Break slide：官方 `1-4[8:3]b,`；官谱也常见 `1b>8` 头部写法，解析器都应支持。
- 星头按下后，先等**当前 BPM 的 1 拍**才开始移动；方括号是移动时长。
  - `[d:c]`、`[bpm#d:c]`、`[bpm#sec]`、`[wait##sec]`、`[wait##d:c]`、`[wait##bpm#d:c]`。

### 形状方向（容易错）
- 按钮 1 在右上，顺时针 1~8。
- `>` / `<` 的方向取决于起点是否在上半（7/8/1/2）：
  - `>`：起点上半 → 顺时针，否则逆时针；
  - `<`：起点上半 → 逆时针，否则顺时针。
- `^`：最短外圈弧；同键/正对面非法。
- `v`：起点→中心→终点；正对面非法。
- `V`：`xVyz`，x 与 y 只能差 2 格；y 相对 x 为 6 时 z 相对 x 为 1~4，否则 z 相对 x ≥4。
- `s/z`：`起点 → B(start-2) → B(start+2) → 终点`，z 交换两个 B；终点只允许正对面。
- `w`：终点只允许正对面；用 `wifi_0..10.png` 11 片扇形 + 3 个终点星（end-1/end/end+1）。
- `p/q/pp/qq` 的真实轨迹是切线/圆弧组合，不是简单折线；详见几何参考。

## 绘制时不要凭感觉
1. 先按 `.dsh/skills/simai-chart/references/majdataplay-geometry.md` 计算几何。
2. 需要可运行示例时参考 `slide-answers.html` 的 JS（`circle()`、`buildSimple()`、`calcTan()`）或 `scripts/reference_renderer.py`。
3. 素材只用 `assets/skin/`，不要改用 `reference/MajdataPlay/.../Skins/default`：
   - `star.png`（蓝白五角星）、`slide.png`（向左的青色箭头，需按切线旋转）
   - `star_break.png`、`slide_break.png`
   - `wifi_0..10.png`、`tap.png`、`hold.png` 等
4. 判断“画得对不对”优先做 SVG 自测页（参见 `slide-answers.html`），不要只靠文字描述。

## 工作边界
- 解析/校验/渲染优先写成可复用脚本，不要每次让模型手算。
- 修改现有文件前先读；不要覆盖与任务无关的内容。
- 本项目已有 `tools/ffmpeg/bin/{ffmpeg,ffprobe}.exe`，视频合成可用它。
- 许可证：MajdataPlay 源为 GPLv3；仅本地分析/演示可直接使用素材，若要分发需遵守其许可，不要带入 xxlb 相关素材。
