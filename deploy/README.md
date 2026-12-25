# 发布到 Linux 服务器

两个版本默认提供受密码保护的工作台。打包、推送代码和发布网站是三个独立操作，仓库没有自动发布到生产主机的任务。

| 部署包 | 渲染与存储 | 管理员配置模型 | 目标主机 |
| --- | --- | --- | --- |
| [浏览器版与 Go 网关](browser-guide.txt) | 访客电脑渲染，关闭前下载 | `/opt/flycut-hk/browser/models.json` | Linux x86-64，Docker，系统 CA 证书 |
| [Node.js 与 FFmpeg 版](guide.txt) | 服务器渲染，素材和历史作品保存在服务器 | `/opt/flycut-hk/store/config/models.json` | Linux，Docker，可访问基础镜像和软件源 |

## HTTP 公开演示

运行 `python deploy/build.py --host <服务器IPv4> --http-only --public-demo` 从当前 Git 提交生成 `dist/FlyCut-HK-Demo.zip`。解压后按包内说明部署。只开放 TCP 80，访客无须登录，任何人均可上传和使用服务器渲染资源。不要上传私密素材或分享含敏感内容的下载链接。

演示使用内置剪辑，不开放模型配置、全站历史列表和全局清理。无访客账号，作品列表仅保留在当前页面。上传和导出只写入独立挂载的 `/opt/flycut-hk/demo`，服务启动时及此后每十分钟在空闲时清理超过两小时的临时文件。原版数据目录保持独立。

## 已有默认 HTTPS 部署包

1. 确认目标主机和数据备份。若旧网关承载多个域名，切换将影响这些网站。确认能通过 SSH 管理主机，公网可达 TCP 80 和 443，服务器可以联系证书颁发服务。请保持 SSH 仅对受信任的管理来源开放。
2. 在有 OpenSSH 的 Windows 上完整解压。双击 `Status-Windows.cmd` 核对目标、容器和端口。这个命令只读。确认已记录旧站的数据位置。
3. 运行 `Deploy-Windows.cmd`。上传和执行可能各提示一次 SSH 密码。服务预检通过后，脚本会正常停止已识别的 AI Studio、已选容器和上一版 FlyCut，保留容器和卷。未确认的端口占用会阻止切换。
4. 等待站内和外网验证。HTTP 应跳转至 HTTPS，浏览器会提示输入独立的网站账号 `flycut` 和本次生成的密码。登录后用示例素材从试剪走到导出。禁止在网页输入 SSH 密码。
5. 如需回退，先查看状态。未完成的切换显示 `pending`，上次成功的版本显示 `active`。部署仍在运行时应等待。确认没有自动恢复后，运行一次 `Rollback-Windows.cmd`，再核对旧站、数据库及端口。每运行一次会尝试回退一版。

自定义 SSH 端口时，在解压目录的 PowerShell 中运行 `powershell.exe -NoProfile -File .\FlyCut-HK.ps1 -Action Status -SshPort 2222`，按需将动作改为 `Deploy` 或 `Rollback`。请使用正确的端口和已核实的主机指纹。

## 从源码制作部署包

在 Git 仓库根目录使用 Python 3.10+ 和 Git。脚本读取当前提交的文件，先提交准备发布的改动。以下为示例地址，部署前替换成主机公网 IPv4。生成的 ZIP 带有该地址，只交给管理员。

### 浏览器剪辑版

构建机还需要 Node.js 22+、npm 和 Go 1.22+。打包会在临时目录安装锁定的前端依赖、重建页面、运行浏览器与 Go 测试、交叉编译 Linux amd64 程序并校验 Caddy 发行包。目标服务器从上传的程序构建两个镜像。

```sh
python3 deploy/build.py --browser --host 192.0.2.10
```

输出为 `dist/FlyCut-HK-Go.zip`。若确认名为 `nginx` 的容器正发布 80 或 443 且可以停用，打包时追加 `--take-over-nginx`。此参数只匹配该名称且发布网站端口的容器。省略后可在部署时按名称选择。已下载固定版本的 Caddy 时可追加 `--caddy-archive /path/to/caddy_2.11.9_linux_amd64.tar.gz`，脚本仍校验摘要。

### Node.js 服务器渲染版

```sh
python3 deploy/build.py --host 192.0.2.10
```

输出为 `dist/FlyCut-HK-Deploy.zip`。此模式在服务器构建 Node.js 和 FFmpeg 镜像，运行试剪测试后才切换。使用已有的 Node.js 数据卷时，先核对模型配置、作品及访问范围。

### HTTP 单端口部署

Node.js 服务器版可用 `python deploy/build.py --host 192.0.2.10 --http-only` 构建。该包只映射 80，禁用跳转、TLS 和证书申请，未登录返回 401。网站登录、素材和设置均明文传输。请使用独立的网站密码，避免在公网提交敏感数据。公网浏览器渲染需要安全上下文，Go 包不支持此参数。

### 资源控制

Node 镜像在构建时分析三条内置参考片。部署环境可以通过 `FLYCUT_CPUS` 和 `FLYCUT_MEMORY` 限制应用容器资源，例如 2 核小型主机用 `FLYCUT_CPUS=1.8 FLYCUT_MEMORY=2g bash ops/deploy.sh`。不指定时沿用 Docker 默认值。网关模式下服务接收上传或开始渲染前检查可用空间，预留 2 GiB。一次最多同时上传两个文件，剪辑与合成串行执行。

## 上线检查与故障恢复

| 现象 | 核对方法 |
| --- | --- |
| 首页仍是旧站 | 运行状态脚本，查看旧网关是否仍在 80/443、脚本是否停在预检或已经恢复旧服务 |
| HTTPS 超时或证书校验失败 | 检查公网路由、80/443 入站、服务器时钟、证书申请日志。不要跳过证书校验 |
| 登录前返回 401 | 同时核对响应头 `X-FlyCut-Gateway`。浏览器版为 `hk-go1`，Node.js 版为 `hk1` |
| 站内正常，Windows 校验失败 | 先验证外部网络，脚本不会因这一步自动回滚 |
| 需要恢复上一版 | 检查 `/opt/flycut-hk/releases/<版本>/changed.tsv`，使用回滚脚本，保留旧容器和卷 |

网关只向外映射 80/443。Go 服务接收受限的模型请求，Node.js 服务另有上传和渲染接口。两版模型文件各自独立，切换不会自动迁移。回滚只恢复服务状态，不能恢复被删文件或代替数据库备份。站点密码、内部凭据、证书、用户作品与真实模型配置都应留在服务器私有目录。
