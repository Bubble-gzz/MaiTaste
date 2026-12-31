# MaiTaste

MaiTaste 是一个面向 maimai DX 谱面的赏析、分析与辅助创作工具。

项目的核心目标不是单纯“把谱面播放出来”，而是让玩家、谱面作者和谱面研究者能够更直观地理解谱面结构、配置、运动轨迹、手序安排与创作手法，并在此基础上建立可复用、可检索、可比较的谱面分析数据。

## 当前进度

目前已经完成或正在完善的基础能力：

- 解析 `maidata.txt` / `maidata(reviewed).txt`
- 复刻 MajdataPlay 风格的谱面预览
- 贴图、音效、背景、Intro 和判定区显示
- Slide 路径、星星、Wifi、Touch、Hold 等音符的渲染
- 左右手手序标记与 `LR` 双手标记
- 手部位置、手部朝向、拖尾、同键位抬手和 Slide 轨道跟踪
- 评阅结果写回 `maidata(reviewed).txt`
- 进度条分段与段落标题/颜色编辑（T 键或分段按钮切分，随评阅信息保存在 `maidata(reviewed).txt`）
- 页面设置自动保存到谱面目录的 `config.json`

## 长期方向

### 1. 谱面数据统计

建立统一的数据统计范式，让不同谱面、不同难度、不同版本的谱面可以用同一套定义进行比较。后续可能包括：

- 位移幅度和移动距离
- 位移路线交叉点
- 出张与远距离配置
- 各按键物量分布
- 配置类型和使用频率
- 密度、速度、BPM 变化、滑动路径等统计
- 每项指标的定义、单位、计算版本和可视化方式

指标应当尽量由规范化后的谱面数据确定性计算，避免依赖渲染帧或人工观感。

### 2. 谱面库与检索

未来希望支持对谱面库进行检索和比较，例如：

- 按难度、BPM、物量、配置、位移特征筛选
- 按谱面结构、neta、创作手法搜索
- 查看同一谱面不同难度之间的差异
- 在播放器中叠加分析结果和可视化图层

### 3. 手动标记

程序不擅长识别的谱面语义，可以通过手动标记补充，例如：

- 谱面结构段落
- neta 元素
- 特殊配置
- 创作手法、致敬或引用
- 对某段谱面的主观评价

手动标记应当和 AI/程序统计结果分开保存，避免把主观标签误认为客观指标。

### 4. 谱面评价与比赛打分

后续可以建立评分系统，用于谱面创作比赛或谱面评价，例如：

- 按不同维度配置权重
- 将统计指标、人工标记和评委打分结合
- 输出可解释的评分明细
- 支持多份谱面对比和结果导出

## 使用方式

1. Use Chrome or Edge to open `src/chart-preview.html` directly.
2. Select a chart project folder containing:
   - `maidata.txt` (or `maidata(reviewed).txt`)
   - `track.mp3`
   - `bg.png` or `bg.jpg`
3. Settings are saved to the project's `config.json`.
4. Reviewed charts are written to `maidata(reviewed).txt`.

## 仓库结构

- Web application source: `src/chart-preview.html` and `src/js/*.js`.
- Project skills: `.dsh/skills/`.
- Runtime assets: `assets/skin`, `assets/sfx`, `assets/intro`, `assets/fx`.
- Local reference material: `reference/` (ignored by Git).
- Generated artifacts and probe scripts: `.local/` (ignored by Git).
- Image/audio/video binaries are managed with Git LFS. Run `git lfs install` after cloning.

相关 skill：

- `maimai-dx-rules`：游戏规则、判定区、定数、计分等
- `simai-chart`：simai 语法、解析与 Slide 几何
- `maitaste-app`：网页架构、资源、配置与项目行为
- `maitaste-hand`：手序标记与手部动画
- `maitaste-review`：评阅文件格式
