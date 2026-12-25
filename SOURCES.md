# 上游来源与集成范围

## OpenReel

[Augani/openreel-video 的固定版本](https://github.com/Augani/openreel-video/tree/a245e661f4a674e490667861df5f06419abb5d37) · MIT，详见 sources/OpenReel/LICENSE。

完整下载快照的 SHA-256 为 b779fb6bd511addfe7e919feffb973cd9c5d8457b617ffcbf7b9f49fca2ed506。仓库下载自 GitHub main 分支归档，提交号与下载时 git ls-remote HEAD 的结果一致。

FlyCut 选取 portable-project.ts 及构建时关联的 TypeScript 源码。可用 npm run build:reel 重建。生成工程时调用 createPortableEdit 和 parsePortableEdit，导入效果参见 reel/README.md。完整 OpenReel 客户端未随应用启动。

## Agentcut

[deifos/Agentcut 的固定版本](https://github.com/deifos/Agentcut/tree/d75d6c2a777d2845322a2967bab977eeab6e1eca) · MIT，详见 sources/Agentcut/LICENSE。

完整下载快照的 SHA-256 为 2781a8b5f3f6a4575e4ec4aba8702e7c0fb4100c91754d601fd4f11946a51fde。提交号与下载时 git ls-remote HEAD 的结果一致。

读取 packages/agentcut/src/studio/reference-measure.ts 的签名收集和分析代码，保留原始算法，使用本地解码入口和镜头统计。可用 npm run build:style 重建。没有启用上游的网络下载、模板音乐库、Remotion 渲染器和编程客户端。

## 模型和运行环境

- [TensorFlow.js](https://github.com/tensorflow/tfjs) 4.22.0，随附 Apache 2.0 及 vendor/net.cjs.LEGAL.txt。推理入口可用 npm run build:model 重建。
- [MobileNet v1 0.25/224](https://storage.googleapis.com/tfjs-models/tfjs/mobilenet_v1_0.25_224/model.json) 取自 TensorFlow.js 模型存储。保留模型架构和权重，将原始 55 个权重分片按清单顺序合并成 models/weights.bin。仅使用全局平均池化特征。
- [Node.js](https://nodejs.org/) 与 [FFmpeg](https://ffmpeg.org/) 通过本地进程运行。Windows x64 首次启动时如有缺失，从官方 Node.js 发行目录及 [GyanD 构建](https://github.com/GyanD/codexffmpeg/releases/tag/9.1) 下载。地址、固定版本和 SHA-256 均见 setup/Tools.ps1。压缩包内不分发两者的可执行程序。
- public 下的 21 条内置样片均为项目素材制作的无声短片。其中 r9 至 r20 用原有示例图按镜头表制作，可运行 `node setup/build-samples.mjs` 重建这 12 条视频及 21.jpg 至 32.jpg 封面。

## 免安装浏览器版

- 浏览器版与原生服务共用 core/planner.mjs、core/protocol.mjs、Agentcut 的帧签名与切点分析、OpenReel 工程模块和同一套 MobileNet 权重。浏览器从 Blob 读取素材，按画面时间抽样，使用 Canvas 绘制与工程同一时间轴的转场。
- [Mediabunny 1.66.8 源码](https://registry.npmjs.org/mediabunny/-/mediabunny-1.66.8.tgz) 负责媒体解析、WebCodecs 调用和封装，MPL 2.0。未修改上游源码。
- [Mediabunny AAC Encoder 1.66.8 源码与重建步骤](https://registry.npmjs.org/@mediabunny/aac-encoder/-/aac-encoder-1.66.8.tgz) 通过浏览器内嵌 WebAssembly 提供可选 AAC 编码。该依赖附带未修改的 [FFmpeg 源码版本](https://github.com/FFmpeg/FFmpeg/tree/60a2818f76dcd1fee3155b1791304af104a0fc1b) 编译产物。发布的 HTML 中的 notices 区块包含授权文本、上游链接和编译方法。可在修改组件后使用 npm run build:browser 重新打包。
- Go 网关仅使用标准库。所有打包示例均使用本项目已有的演示素材，未添加配乐。

## 服务器部署所用组件

- 浏览器版的 Go 程序嵌入 `gateway/embed/index.html` 与 `gateway/embed/instructions.txt`。运行 `npm run test:browser` 会生成这两个文件。桌面模式监听回环地址，容器模式由 `gateway/hosting.go` 提供私有入口。
- [Caddy 2.11.9 Linux amd64](https://github.com/caddyserver/caddy/releases/tag/v2.11.9) 用于 HTTPS 与站点登录。浏览器部署包校验官方压缩包的 SHA-256 后只复制 Caddy 可执行文件与所附许可证。固定下载地址与摘要在 [browser_kit.py](deploy/browser_kit.py)。两个镜像使用部署主机上的 CA 证书文件。
- Node.js 服务器版使用 [Dockerfile](deploy/Dockerfile) 中固定的 Node 基础镜像和部署脚本中指定的 Caddy 镜像，FFmpeg 来自构建时的软件源。该模式不会使用浏览器部署包的 Go 程序。
- 两种打包命令及凭据保管方式见[部署文档](deploy/README.md)。生成的 HTML、可执行程序、包含目标地址的部署包、用户作品和私有模型配置均不作为 Git 源码提交。
