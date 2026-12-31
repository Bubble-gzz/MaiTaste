---
name: maitaste-review
description: Understand MaiTaste reviewed-chart import/export, L/R/LR hand marker format, hand-mark synchronization rules, and save/export feedback behavior. Use when changing maidata(reviewed).txt handling or review workflow.
---

# MaiTaste Review Format

本 skill 记录 `maidata(reviewed).txt` 的导入、导出和手标记格式。

## 文件选择

- 打开谱面项目时，若目录中存在 `maidata(reviewed).txt`，优先加载它；否则加载 `maidata.txt`。
- 原始 `maidata.txt` 不会被修改。
- 保存按钮写入当前项目目录的 `maidata(reviewed).txt`。

## 手标记语法

标记写回 note token，而不是单独的元数据文件：

- Tap / Hold / Touch：
  - 左手 `4L`
  - 右手 `4R`
  - 双手 `4LR`
- Slide 头：
  - `1R-4[8:3]`
  - 双手 `1LR-4[8:3]`
- Slide 轨道：
  - `1-4[8:3]L`
  - 双手 `1-4[8:3]LR`
- 头和轨道同时标记：
  - `1R-4[8:3]L`
- 修饰符与标记顺序：
  - `4bR`
  - `1bR-4[8:3]bL`
- 无标记时不写任何 L/R 后缀。

解析器必须接受 `L`、`R`、`LR`/`RL`，并把 `LR`/`RL` 解析为状态 `3`。`handMark()` 输出 `L`、`R`、`LR`。

## 标记同步

- 点 Slide 头会把同组所有 Slide 头和所有路径轨道设为同一状态。
- 头和轨道都未标记时，点任意一个会把头和轨道一起标记。
- 头和轨道已有标记时，轨道可单独再次点击切换。
- 多路径 Slide 共享头标记；点某个头会影响整组路径。
- 未标记的 Note 不参与任何手部处理，但导出时保持无标记。

## 保存行为

- 成功写入后：
  - 右下角保存按钮变为灰色禁用
  - 顶部显示绿色 toast“保存成功”
- 之后修改手标记或切换难度会使按钮重新启用。
- 保存失败会弹出错误对话框。
- 配置保存（`config.json`）与评阅文件保存是两套独立逻辑，不要混淆。
- 页面左侧不显示“设置已保存”的提示；设置自动保存是静默的。

## 导出实现位置

- `renderReviewPart()`、`buildReviewedBody()`、`buildReviewedText()` 在 `src/js/50-runtime.js`。
- `exportReviewed()` 负责写文件和 toast/按钮状态。
- `handMark()` 负责状态到 `L`/`R`/`LR` 的转换。
- 解析手标记的入口在 `src/js/10-chart.js` 的 `handOfMarker()`，并支持 Tap/Hold/Touch/Slide 头/Slide 轨道。

## 注意

- 手标记是评阅格式的一部分，不是 simai 官方语法的通用扩展；修改格式前先确认兼容性。
- 不要把“未标记默认右手”的旧规则重新引入；当前规则是未标记不处理。
