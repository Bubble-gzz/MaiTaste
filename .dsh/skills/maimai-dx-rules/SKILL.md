---
name: maimai-dx-rules
description: Understand maimai DX game-level rules independent of the MaiTaste web app: touch judgment areas, button/touch group layout, rating constants, skip rules, scoring, and related timing mechanics. Use when working with maimai DX rule data rather than simai parsing or UI implementation.
---

# maimai DX Rules

本 skill 记录 **maimai DX 游戏本身的规则和几何**，与 MaiTaste 网页实现分离。

## 内容边界

- 本 skill：游戏规则、判定区、定数、跳区、计分、游戏时序
- `simai-chart`：simai 语法、maidata 解析、Slide 路径几何和渲染公式
- `maitaste-app`：网页源码、资源、配置、界面和实现细节
- `maitaste-hand`：MaiTaste 的手部标记与手部动画

修改网页显示逻辑时，不应直接改变这里的游戏事实；发现规则文档与实现不一致时，先标出差异并确认哪个是官方规则、哪个是渲染近似。

## References

- `references/judgment-areas.md`：8 个按键、34 个触摸判定区、A/B/C/D/E 分组、中心坐标、编号和当前网页显示的近似边界
- `references/rating-constants.md`：定数相关规则（待补充）
- `references/skip-rules.md`：跳区相关规则（待补充）
- `references/scoring.md`：计分相关规则（待补充）
- `references/timing-and-judgment.md`：判定与时间规则（待补充）

## 写作原则

记录规则时区分三类内容：

1. **确定的游戏规则**：官方资料或可靠参考实现可直接确认的事实
2. **参考实现定义**：例如 MajdataPlay 的坐标/几何常量，注明来源路径
3. **MaiTaste 的显示近似**：网页为了可视化采用的区域画法，不等于实际传感器物理形状

不确定的规则不要写成确定结论；缺少来源时标记“待确认”。

## 参考来源

- `reference/simai-docs/`：simai 官方文档与传感器布局图
- `reference/MajdataPlay/MajdataPlay/Assets/Scripts/IO/Base/Enums/SensorArea.cs`
- `reference/MajdataPlay/MajdataPlay/Assets/Scripts/IO/Base/Extensions/SensorAreaExtensions.cs`
- `reference/MajdataPlay/MajdataPlay/Assets/Scripts/Scenes/Game/Utils/NoteHelper.cs`

`reference/` 是本地参考目录，可能被 Git 忽略；在干净克隆中可能不存在。
