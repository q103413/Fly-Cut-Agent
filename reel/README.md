# FlyCut 与 OpenReel 的工程衔接

FlyCut 使用 OpenReel 的可移植工程核心生成并校验时间线。项目自带的 `openreel-core.mjs` 直接打包自 [OpenReel](https://github.com/Augani/openreel-video/tree/a245e661f4a674e490667861df5f06419abb5d37) 的 `packages/core/src/editing/portable-project.ts` 和它依赖的模块，授权见 `OPENREEL-LICENSE`。使用 FlyCut 生成工程时不需要安装 OpenReel 网页客户端。

浏览器版、Go 托管版及 Node.js 版共用 `bridge.mjs`。浏览器导出时工程只保留在当前页面，关闭前请下载。Node.js 版在合成后将工程和成片保存在作品目录。两者都需要另行保留原素材。工程 JSON 可能含文件名，分享前请检查。

## 区分个人模板、工程和成片

| 要完成的操作 | 使用方式 | 保存内容 |
| --- | --- | --- |
| 换一批素材再剪同款 | 在分析结果或精修方案点「保存为我的模板」，从「上传同款」复用 | 当前浏览器保存名称、切点、转场和比例 |
| 在外部继续编辑 | 点「下载工程」并保留原始文件 | OpenReel 时间线与来源信息。精修后的时长和入点保留，飞剪的镜头锁定状态不随工程迁移 |
| 播放与分享 | 确认合成后下载视频 | Node 版输出 MP4，浏览器版依编码器支持输出 MP4 或 WebM |

## 在 OpenReel 中继续剪辑

1. 下载 FlyCut 导出的 JSON，保留使用过的原视频和图片。工程记录文件名和大小等匹配信息，媒体文件需要单独保存。
2. 在支持可移植工程 v3 的 OpenReel 网页端新建空白项目，导入相同的原始媒体。
3. 进入 AI 编辑工作区，展开「编辑 JSON 和可复用预设」，先读取 JSON 文件，再按「导入编辑 JSON」。导入会替换当前时间线，可撤销。
4. 如有缺失，使用「重新链接」为对应的占位素材选择原文件。若有同名同大小的不同文件，请先检查每个占位素材对应的内容。

工程包不内嵌原始素材。霓虹光轨、爆破粒子等动态光效会合入导出视频，OpenReel JSON 中没有这些光效。在本机 FlyCut 中可通过「我的作品」→「查看」→「继续精修」修改已合成的作品。

导出的主轨保留镜头顺序、素材入点、时长和入场关键帧。第二条静音轨道用于转场背景。OpenReel 可移植工程无法存储渲染时使用的冻结帧，视频底图使用相邻片段末尾约 0.05 秒的低速播放近似，首帧背景的模糊效果也可能有细微差异。以 FlyCut 实际导出的 MP4 或 WebM 为最终成片。

## 开发与验证

`bridge.mjs` 的 `toOpenReel(plan)` 生成项目，调用上游的 `createPortableEdit()` 和 `parsePortableEdit()` 校验并返回可保存为 JSON 的普通对象。时间单位为秒。示例输入可参考 `bridge.test.mjs`。测试覆盖跨素材切换、转场、缺失媒体、重新链接、导出与重新读入、非法 ID 和素材越界。

在本目录运行以下命令即可复测。

```sh
node --test bridge.test.mjs
```

开发者可在仓库根目录执行下列命令，使用已提交的上游 TypeScript 源码重建核心模块并验证两条导出路径。更新核心后请重新构建 Go 程序。

```sh
npm ci
npm run build:reel
node --test reel/bridge.test.mjs
npm run test:browser
```

可使用 [示例工程](../examples/FlyCut-Demo.openreel.json) 与 `public` 下的 `6.jpg`、`0.jpg`、`2.jpg`、`4.jpg` 测试重新链接。固定的上游版本及许可证见 [SOURCES.md](../SOURCES.md)。
