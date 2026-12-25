# 参考视频分析

FlyCut 直接使用了 [Agentcut Style Spy 源文件](https://github.com/deifos/Agentcut/blob/d75d6c2a777d2845322a2967bab977eeab6e1eca/packages/agentcut/src/studio/reference-measure.ts) 中的 `signatureCollector` 和 `analyzeSignatures`。该部分代码采用 MIT 许可证，版权信息见 [LICENSE.Agentcut](LICENSE.Agentcut)。

## 浏览器剪辑版

浏览器通过 `browser/media.mjs` 从用户选中的文件解码采样，再调用 `measure.mjs` 和 `summarize.mjs`。参考片最多分析开头 60 秒，按每秒 25 帧取样。普通素材 60 秒内每秒取 25 帧，超过 60 秒至 180 秒每秒取 10 帧，更长每秒取 5 帧。画面解码能力取决于浏览器。无需在用户设备上运行 FFmpeg 命令。

共用规划器 `core/planner.mjs` 对参考片选取最多 36 个有效镜头，对每个素材抽取最多 10 个候选区间。亮度、运动与 MobileNet 特征用于匹配候选。参考片本身不自动加入成片。若需要精确复现取景和运镜，请在时间线核对并调整。

「跟随参考」把检测到的切换类型映射为转场效果。实际时长由排片结果决定。排查节奏偏移时，分别对比参考片的切点、方案中逐镜累加的时长，以及导出后重新检测到的切点。参见[三组可复现的参考剪辑样例](../docs/reference-editing-validation.md)。

## Node.js 命令行

在项目根目录运行以下命令。需要 Node.js 和可执行的 FFmpeg，支持使用环境变量 `FFMPEG_PATH` 指定安装位置。

```sh
node style/analyze.mjs /path/to/reference.mp4
node --test style/analyze.test.mjs
```

FFmpeg 按时间戳以每秒 25 帧读取本地视频，每帧转为 64 × 64 灰度图。独立命令行默认分析最长 10 分钟的文件。剪辑工作台调用 `analyze` 时会为参考片设置 `reference: true`，只取前 60 秒。Agentcut 根据画面亮度变化、空间分布和相邻帧距离分离镜头与短暂闪光。FlyCut 将帧号转换为秒并计算各镜头的相对运动强度与亮度。结果 JSON 包含以下字段。

| 字段 | 含义 |
| --- | --- |
| duration | 采样时长，单位为秒，精度约 0.04 秒 |
| cuts | 各镜头起始时间，含 0，单位为秒 |
| shots | 镜头的 start、end、相似画面组 look、运动强度 motion、亮度 brightness 和边界类别 kind |
| flashes | 可能的短闪时间点，单位为秒 |
| rhythm | 每约半秒的画面变化量，范围 0 到 9 |
| fps | 分析采样帧率 |

分析只读取视频画面。闪光、快速摇镜和渐变可能导致误判。运动强度反映像素变化量，不能直接推断具体摄影动作或镜头主体。

## 重建与验证

在仓库根目录使用 Node.js 24 执行 `npm run build:style`，从随附的 `sources/Agentcut` 提取算法。核实[上游版本与许可](../SOURCES.md)，执行 `node --test style/analyze.test.mjs` 和 `npm run test:browser`。更新算法后请重新生成浏览器页面和 Go 程序。
