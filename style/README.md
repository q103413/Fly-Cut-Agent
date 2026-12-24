# 参考视频分析

FlyCut 直接使用了 [Agentcut Style Spy 源文件](https://github.com/deifos/Agentcut/blob/d75d6c2a777d2845322a2967bab977eeab6e1eca/packages/agentcut/src/studio/reference-measure.ts) 中的 `signatureCollector` 和 `analyzeSignatures`。该部分代码采用 MIT 许可证，版权信息见 [LICENSE.Agentcut](LICENSE.Agentcut)。

在项目根目录运行以下命令。需要 Node.js 和可执行的 FFmpeg，支持使用环境变量 `FFMPEG_PATH` 指定安装位置。

```sh
node style/analyze.mjs /path/to/reference.mp4
node --test style/analyze.test.mjs
```

FFmpeg 按时间戳以每秒 25 帧读取本地视频，每帧转为 64 × 64 灰度图。参考视频最长 10 分钟。Agentcut 根据画面亮度变化、空间分布和相邻帧距离分离镜头与短暂闪光。FlyCut 将帧号转换为秒并计算各镜头的相对运动强度与亮度。结果 JSON 包含以下字段。

| 字段 | 含义 |
| --- | --- |
| duration | 采样时长，单位为秒，精度约 0.04 秒 |
| cuts | 各镜头起始时间，含 0，单位为秒 |
| shots | 镜头的 start、end、相似画面组 look、运动强度 motion、亮度 brightness 和边界类别 kind |
| flashes | 可能的短闪时间点，单位为秒 |
| rhythm | 每约半秒的画面变化量，范围 0 到 9 |
| fps | 分析采样帧率 |

分析只读取视频画面。闪光、快速摇镜和渐变可能导致误判。运动强度反映像素变化量，不能直接推断具体摄影动作或镜头主体。

如需更新上游算法，在 `style/` 下使用 Node.js 24 执行 `node import-agentcut.mjs <Agentcut 仓库目录>`，并核实代码版本、许可证和测试结果。已生成的 `measure.mjs` 无需重复构建。
