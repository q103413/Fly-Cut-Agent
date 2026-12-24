# Windows 部署包

此目录提供单工作台的服务器部署模板。仓库中不包含实际服务器地址、站点密码、模型密钥或使用记录。

打包需要从 Git 仓库运行，使用 Python 3.10 或更新版本以及 Git。将下面的示例 IP 换成目标主机的公网 IPv4 地址。

    python deploy/build.py --host 192.0.2.10

脚本只读取当前已提交的 HEAD，生成 dist/FlyCut-HK-Deploy.zip。它不会连接服务器或推送 Git。仅将生成的压缩包交给有权限的管理员，包中包含目标地址。

## 上线前

- 完整解压并阅读「使用说明.txt」。本模板用于在已有 Docker 的 Linux 主机切换服务，要求 Windows OpenSSH 可通过 root 访问主机。
- `Status-Windows.cmd` 查询现有服务。`Deploy-Windows.cmd` 会停止匹配的 AI Studio、上一版本 FlyCut 和明确指定的旧服务，接管 80/443 端口。请先自行核对目标机器、端口和数据备份。
- 旧版容器、数据卷和原有文件保留。`Rollback-Windows.cmd` 用于还原上一次切换涉及的服务状态。
- 运行时由 HTTPS 网关认证。模型配置在应用数据目录中，下载新包或重新构建镜像不会带出密钥。同一工作台的所有登录者共享模型配置和额度。
