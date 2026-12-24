# FlyCut 与 OpenReel 的工程衔接

FlyCut 使用 OpenReel 的可移植工程核心生成并校验时间线。项目自带的 `openreel-core.mjs` 直接打包自 [OpenReel](https://github.com/Augani/openreel-video/tree/a245e661f4a674e490667861df5f06419abb5d37) 的 `packages/core/src/editing/portable-project.ts` 和它依赖的模块，授权见 `OPENREEL-LICENSE`。使用 FlyCut 生成工程时不需要安装 OpenReel 网页客户端。

## 在 OpenReel 中继续剪辑

1. 下载 FlyCut 导出的 JSON，保留使用过的原视频和图片。工程记录文件名和大小等匹配信息，媒体文件需要单独保存。
2. 在支持可移植工程 v3 的 OpenReel 网页端新建空白项目，导入相同的原始媒体。
3. 进入 AI 编辑工作区，展开「编辑 JSON 和可复用预设」，先读取 JSON 文件，再按「导入编辑 JSON」。导入会替换当前时间线，可撤销。
4. 如有缺失，使用「重新链接」为对应的占位素材选择原文件。若有同名同大小的不同文件，请先检查每个占位素材对应的内容。

导出的主轨保留镜头顺序、素材入点、时长和入场关键帧。第二条静音轨道用于转场背景。OpenReel 可移植工程无法存储 FFmpeg 合成的冻结帧，视频底图使用相邻片段末尾约 0.05 秒的低速播放近似，首帧背景的模糊效果也可能有细微差异。以 FlyCut 渲染出的 MP4 为最终成片。

## 开发与验证

`bridge.mjs` 的 `toOpenReel(plan)` 生成项目，调用上游的 `createPortableEdit()` 和 `parsePortableEdit()` 校验并返回可保存为 JSON 的普通对象。时间单位为秒。示例输入可参考 `bridge.test.mjs`。测试覆盖跨素材切换、转场、缺失媒体、重新链接、导出与重新读入、非法 ID 和素材越界。

在本目录运行以下命令即可复测。

```sh
node --test bridge.test.mjs
```

重建核心模块时可在项目根目录运行 npm ci 和 npm run build:reel。若需要从完整仓库重新取材，可在本目录使用以下命令。

```sh
npm exec --yes --package=esbuild@0.25.12 -- esbuild ../../upstream/openreel-video-main/packages/core/src/editing/portable-project.ts --bundle --platform=neutral --format=esm --target=es2022 --outfile=openreel-core.mjs --banner:js="/*! OpenReel, Augustus Otu and Contributors (2024-2026), MIT. See OPENREEL-LICENSE */"
```
