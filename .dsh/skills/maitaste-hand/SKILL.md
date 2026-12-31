---
name: maitaste-hand
description: Understand and modify MaiTaste hand sequencing, finger/hand marking, target priority, same-key bounce, Slide hand tracking, hand icon orientation, hand trails, and hand display settings. Use when changing hand visualization, hand marks, or hand movement behavior.
---

# MaiTaste Hand System

本 skill 记录手部标记和手部动画的当前规则。涉及手部代码时优先读它，再读 `src/js/40-hand.js` 和 `src/js/20-assets.js`。

## 手标记数据

每个 note 的 `hand` / `trackHand`：

- `0`：未标记
- `1`：左手 `L`
- `2`：右手 `R`
- `3`：双手 `LR`

鼠标操作：

- 左键：标记为左手；再次左键取消；当前为右手或双手时覆盖为左手
- 右键：标记为右手；再次右键取消；当前为左手或双手时覆盖为右手
- 中键：同时标记左右手；再次中键取消；当前单手时改为双手
- 中键上同时使用 `mousedown` 并阻止默认滚动

未标记的 Note **任何手都不处理**，不再默认右手。

## Slide 标记同步

- Slide 头标记会同步其所有 Slide 轨道的标记。
- Slide 头和轨道都未标记时，标记任意一个会同时标记头和轨道。
- 头和轨道已有标记时，轨道可独立切换；头操作仍会覆盖轨道。
- 多路径 Slide 共享头状态；点 Slide 头会更新同一 `_headGroup` 的所有路径。
- 评阅文件导出使用 `L`、`R`、`LR` 作为手标记。

## 手部目标生成

同一时刻同一只手的目标优先级：

1. Slide 目标
2. Slide 轨道目标
3. 明确标记右手的 Note
4. 未标记 Note（当前不会进入目标）

同一只手同一时刻有多个**普通点目标**时，手的位置取这些目标坐标的平均值。带 Slide 路径的轨道目标保持路径优先级，不参与平均。

其他行为：

- 相邻键位移动沿判定区圆弧。
- Slide 轨道跟随星星路径；WiFi 是双手轨道，沿内收约 20° 的左右侧线。
- `starStartOffsetMs` 会同时提前/延后星星和手部 Slide 轨道起点。
- Slide 启动拍检测接受 `slide.t + slide.wait` 时刻、同键位、同手的任意有效命中目标，包括 Tap、Hold、Slide 头；不再只认 Tap。
- 启动拍检测使用原始 `slide.t + slide.wait`，不使用偏移后的实际滑动起点。

## 同键位抬手

当前规则已简化：

- 同一只手的连续目标若在同一键位，就触发抬手。
- Slide 头不再禁止抬手。
- 之前“下一个目标是 Slide 头时抑制当前 Tap 抬手”的规则已删除。
- Slide 轨道仍沿路径移动，不把路径目标改造成弹起。

抬手动画分四段：

1. 击打后短暂延迟，从当前位置弹起
2. 到达峰值后缓慢落到悬浮高度
3. 悬浮
4. 在下一击打前加速拍下

可调参数（`config.json` 和设置中）：

- `handBounceLiftPct`：峰值高度，默认 `100`（`% HAND_LIFT`）
- `handBounceHoverPct`：悬浮高度，默认 `40`
- `handBounceRiseMs`：弹起时长，默认 `110`
- `handBounceFloatMs`：悬浮过渡时长，默认 `80`
- `handBounceStrikeMs`：拍下时长，默认 `130`
- `handBounceWindowMs`：抬手动作窗口，默认 `450`

总时长不足时三段会按比例压缩。`HAND_LIFT = 1.0 * SCALE`。

## 手图标

- 默认资源：
  - 左手：`assets/skin/glove-left.png`
  - 右手：`assets/skin/glove-right.png`
- 设置中可分别上传左右手图标；为空时显示手套。
- 清除自定义图标后恢复手套。
- `handIconSizePct` 默认 `150`，按 Tap 直径比例缩放。
- `handIconTint` 为 true 时用对应手颜色着色 sprite。
- 手图标朝向：左右肩点分别在屏幕平面 `[CX - 320, CY + 540]` 和 `[CX + 320, CY + 540]`；角度按“肩点 → 当前手位置”计算，`0°` 时图标上方朝上。
- 星头旋转效果当前已取消，不要重新启用，除非用户明确要求。

## 手部显示

- `showSequenceMarks`：显示音符上的 L/R 颜色滤镜。
- `showHandMovement`：显示手图标和拖尾；关闭后隐藏手移动相关显示。
- `handDisplay`：
  - `main`：在主画面显示
  - `mini`：只显示右上角小窗中的判定环、按键和手，不显示音符/背景
- 拖尾长度、宽度、风格：
  - 默认 `trailLengthMs=200`、`trailWidthPct=40`、`trailStyle=neon`
  - 亮度按采样速度变化
- 手移动提前量：`handMoveLeadMs`，默认 `300`
- 手部显示位置的主画面/小窗不是分开的独立模拟，使用同一套位置与角度

## 空闲回位

空闲自动回位功能当前已取消。手在没有后续目标时停在最后一个位置；相关设置也不再暴露。不要擅自恢复，等待用户重新设计。

## 调试提示

- `handPosAt(hand, t)` 是手部位置函数。
- `getHandTimelines()`、`getHandTargets()` 是 `window.__simaiPreview` 暴露的调试接口。
- 排查询问优先看目标生成、`samePos` 判定、`startOffset` 和 `bounceWindow` 的实际时间关系。
