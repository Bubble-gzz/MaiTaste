# MajdataPlay 几何与渲染参考

来源：
- `reference/MajdataPlay/MajdataPlay/Assets/Scripts/Scenes/Game/Misc/Parsing/SlideGeo.cs`
- `.../Parsing/SimaiSlideTranslator.cs`
- `.../Parsing/SlideCodeParser.cs`
- `.../Parsing/Slide/SlidePathConstructor.cs`
- `.../Game/NoteBehaviours/{TapDrop,HoldDrop,SingleSlideBase,SlideBase,WifiDrop}.cs`
- `.../Prefabs/Game/Slides/Slide_Wifi.prefab`

## 坐标与圆
- 按钮(A 组)半径 `MainRadius = 4.80`；按钮 i 角度 `θ = π × (5/8 - i/4)`（源坐标 y 向上，渲染到屏幕时 `y_screen = CY - y_source`）。
- 中心圆（p/q）：圆心 (0,0)，半径 `CenterRadius = 4.8 × cos(3π/8) ≈ 1.836`。
- B 组节点：半径 `GroupBRadius = CenterRadius / cos(π/8) ≈ 1.988`，角度同按钮 i。
- pp/qq 侧边圆：半径 `PPQQRadius = 4.8 × cos(π/8) / 2 ≈ 2.217`；圆心在半径 PPQQRadius、角度 `π × (3/4 - idx/4)`（idx 1..8）；整个圆经过中心与外侧点。
- 判定外圈：圆心 0、半径 4.80。

`SlideGeo.GetCircle(idx)`：
- idx 0：中心圆；
- idx 9：判定外圈；
- idx 1..8：侧边圆（圆心、半径如上）。

## 形状 → Slide Code 翻译
`SimaiSlideTranslator.Translate`：
- `-` → `s K e`；要求顺时针相对键 2..6。
- `>` → `s Q9 K e`（起点上半）或 `s P9 K e`（起点下半）；`Q` 顺时针、`P` 逆时针。
- `<` → 与 `>` 相反（起点上半用 P，下半用 Q）。
- `^` → 取相对顺时针距离 `<4` 的方向 Q，否则 P；同键（0）或正对面（4）抛错。
- `v` → `s C K e`；正对面抛错。
- `p` → `s P0 K e`；`q` → `s Q0 K e`。
- `pp` → 圆 idx = wrap(s+2)，方向 P；`qq` → 圆 idx = wrap(s-1)，方向 Q。
  - pp 的 travel = cwDist(s,e)；qq 的 travel = cwDist(e,s)；travel 为 3 或 4 时重复一次 P/Q 指令（多绕一圈）。
- `s` → 先 B(start-2)，再 B(start+2)；`z` → 交换两个 B；终点必须正对面。命令形如 `s B(a) B(b) K e`。
- `V` → `s A(turn) K e`；turn 相对起点 2 或 6；相对 6 时 end 相对 1..4，否则 end 相对 ≥4。
- `w` → 不翻译成 slide code；`ValidateWifi` 只要求终点正对面。

## 路径构造（SlideCodeParser / SlidePathConstructor）
- 节点→运动圆：若节点已在圆上（距离与半径差 <0.1）不操作；否则从节点作切线到圆（`TangentToCircle`）。
- 运动圆→节点：若节点在圆上，直接弧到该角度；否则先弧到指向终点的切点，再直线到节点。
- 圆→同一圆：`FullCircle`。
- 圆→外圈/侧边圆：`TransferOutData` / `ExternTangentTransfer`。
- 切线角：`CalcTangentAngle(point, circle, isCcw)` = phase(point-center) ± acos(r/|point-center|)，用 IEEERemainder 归一化。
- `ArcToAngle` 会按方向把起止角展开到同一绕行方向；同角度时（skipIfZero=false）走一整圈。

## 关键渲染参数（默认设置）
- `NoteSpeed` 默认 7.0（实际谱面可被设置覆盖）；`HSpeed` 来自谱面/SSV 数据（本项目目前样例为 1）。
- `NoteAppearRate = 0.265`；内圈半径 `1.225`。
- TapDrop / HoldDrop：
  - `timing = t - hit`；`distance = timing * Speed + 4.8`；
  - `destScale = distance * 0.265 + (1 - 0.265 * 1.225)`；
  - `destScale < 0` 时不显示；`distance < 1.225` 时位于半径 1.225、缩放 `destScale`；之后沿半径方向从 1.225 飞到 4.8，缩放 1。
  - Tap 命中后消失。
  - Hold：`holdDistance = (timing - Length) * Speed + 4.8`，并对不足 1.225 的头部/尾部夹取；运行态：
    - `size = distance - holdDistance + 1.4 × holdScale`（holdScale=1）；
    - `centerRadius = (distance + holdDistance)/2`；
    - SpriteRenderer 尺寸宽 1.22、长 size；沿径向指向中心；命中后尾部推进使条缩短。
- Slide 轨迹（Arrow）：
  - 淡入起点 `FadeInTiming = Timing - 3.926913 / Speed`；`FadeInCompletedTiming = Timing - 0.05`；淡入时长 `clamp(结束-开始, 0, 0.2)`；
  - 淡入阶段最大 alpha 0.5，到 `FadeInCompletedTiming` 后 alpha 1.0。
- Slide 星体（SingleSlideBase）：
  - 在 `t > Timing` 后才激活；等待期 `Timing → StartTiming(=Timing+wait)` 内 alpha 从 0 到 1，现代模式 scale = `alpha + 0.5`；经典模式 scale = `1 + alpha/2`；
  - `t >= StartTiming` 后 scale=1.5，按路径进度 `(t-StartTiming)/Length` 沿 StarPositions 插值；
  - 结束后停在终点。
- Wifi（WifiDrop）：
  - 3 个星：右/中/左；终点 = EndPos-1 / EndPos / EndPos+1，半径 4.8；
  - 起点均在 StartPos（非经典模式重合于半径 4.8；经典模式右 +0.11@4.55、左 -0.13@4.55）；
  - 星旋转：`-22.5° × (8 + i + 2 × (StartPos - 1))`（i=右0/中1/左2，Unity Z）；
  - 扇形用 `Slide_Wifi.prefab` 的 11 个子物体 `wifi_1..wifi_11`，分别加载皮肤 `wifi_0..wifi_10`；整体按 `-45°×(StartPos-1)` 旋转。

## Slide_Wifi.prefab 局部数据（子物体顺序 → 皮肤）
| 顺序 | 预fab名 | 皮肤 | 局部 x | 局部 y | 宽 | 高 | scaleX |
|---|---|---|---|---|---|---|---|
| 0 | wifi_1 | wifi_0.png | 1.578 | 3.894 | 1.11 | 0.68 | -1 |
| 1 | wifi_2 | wifi_1.png | 1.389 | 3.392 | 1.60 | 0.90 | -1 |
| 2 | wifi_3 | wifi_2.png | 1.156 | 2.811 | 2.04 | 1.10 | -1 |
| 3 | wifi_4 | wifi_3.png | 0.911 | 2.204 | 2.53 | 1.36 | -1 |
| 4 | wifi_5 | wifi_4.png | 0.641 | 1.597 | 2.98 | 1.54 | -1 |
| 5 | wifi_6 | wifi_5.png | 0.329 | 0.841 | 3.53 | 1.79 | -1 |
| 6 | wifi_7 | wifi_6.png | 0.017 | 0.113 | 4.10 | 2.05 | -1 |
| 7 | wifi_8 | wifi_7.png | -0.280 | -0.610 | 4.64 | 2.26 | -1 |
| 8 | wifi_9 | wifi_8.png | -0.577 | -1.321 | 5.19 | 2.51 | -1 |
| 9 | wifi_10 | wifi_9.png | -0.864 | -2.050 | 5.71 | 2.71 | -1 |
| 10 | wifi_11 | wifi_10.png | -1.225 | -2.868 | 6.53 | 3.13 | -1 |

## 素材方向
- `assets/skin/slide.png` 是**向左**的青色箭头；沿轨迹放置时按其局部左方向对齐切线（屏幕角度需换算）。
- `star.png` 为蓝白五角星；break 用 `star_break.png`，break slide 用 `slide_break.png`。
- `wifi_i.png` 是 V 形扇片；拼出扇形时按上表局部坐标、尺寸、x 翻转，再按起点旋转。

## 可复用代码
- 全形状 SVG 实现：`slide-answers.html` 的 `<script>`（`circle`, `buildSimple`, `calcTan`, `arcToAngle`, `renderWifi` 等）。
- 前 10s 渲染参考：`scripts/reference_renderer.py`（本 skill 内），实现了 Tap/Hold 径向运动、Slide 淡入/星体时序；更早版本 `work/render_preview2.py`。
