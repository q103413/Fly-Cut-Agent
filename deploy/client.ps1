#requires -Version 5.1
param(
    [ValidateSet('Deploy','Rollback','Status')][string]$Action = 'Deploy',
    [ValidateRange(1,65535)][int]$SshPort = 22
)
$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = New-Object System.Text.UTF8Encoding($false)
$target = 'root@@@TARGET_IP@@'
$site = 'https://@@TARGET_IP@@/'
$publicDemo = $false
$expected = 'ARCHIVE_HASH'
$common = @('-o', 'ConnectTimeout=15', '-o', 'ServerAliveInterval=20', '-o', 'ServerAliveCountMax=6', '-o', 'StrictHostKeyChecking=ask', '-o', 'ForwardAgent=no', '-o', 'ForwardX11=no', '-o', 'ClearAllForwardings=yes')
function Get-FlyCutTool([string]$Name) {
    $program = Get-Command $Name -CommandType Application -ErrorAction SilentlyContinue | Select-Object -First 1
    if (-not $program) {throw '没有找到 Windows OpenSSH 客户端。请在 Windows 可选功能中安装 OpenSSH 客户端。'}
    return $program.Source
}
try {
    Set-Location -LiteralPath $PSScriptRoot
    $ssh = Get-FlyCutTool 'ssh.exe'
    Write-Host 'FlyCut 香港服务器  |  @@TARGET_IP@@' -ForegroundColor Cyan
    Write-Host '首次 SSH 登录请对照云控制台核实主机指纹。输入 SSH 密码时屏幕不显示字符。'
    if ($Action -eq 'Rollback') {
        $restore = 'test -f /opt/flycut-hk/rollback.sh && bash /opt/flycut-hk/rollback.sh'
        & $ssh @common -p $SshPort -tt $target $restore
        if ($LASTEXITCODE -ne 0) {throw '恢复未完成，请检查 SSH 连接与服务器上的恢复记录。'}
        exit 0
    }
    if ($Action -eq 'Status') {
        $check = 'set -e; uname -sm; docker ps -a --format ''table {{.Names}}\t{{.Image}}\t{{.Status}}\t{{.Ports}}''; df -h /; if command -v ss >/dev/null; then ss -ltnp ''( sport = :80 or sport = :443 )''; fi; cd /opt/flycut-hk || exit 0; for file in active pending; do if test -s $file; then echo $file; cat $file; fi; done'
        & $ssh @common -p $SshPort -tt $target $check
        if ($LASTEXITCODE -ne 0) {throw '状态读取失败。'}
        exit 0
    }
    $scp = Get-FlyCutTool 'scp.exe'
    $sha = (Get-FileHash -LiteralPath (Join-Path $PSScriptRoot 'flycut-hk.tgz') -Algorithm SHA256).Hash
    if ($sha -ne $expected) {throw '安装包校验失败。请重新解压原始文件。'}
    $id = [Guid]::NewGuid().ToString('N')
    $dest = '/root/.flycut-' + $id
    Write-Host '将停用已识别的 AI Studio@@EXTRA_STOP@@，切换到 FlyCut。保留旧容器和数据卷。'
    if ($publicDemo) {
        Write-Warning '将启用免登录 HTTP 演示，任何人都可以上传和剪辑。请勿上传敏感内容。'
    } elseif ($site.StartsWith('http://')) {
        Write-Warning '仅发布 TCP 80。HTTP 明文传输登录信息与素材，请勿输入敏感内容。'
    } else {
        Write-Host '此版本使用 Caddy 向 Let''s Encrypt 申请 IP 证书。请确保云安全组允许 80/443 入站。'
    }
    Write-Host '上传程序包，使用密码登录时可能会分两次提示。' -ForegroundColor Cyan
    & $scp @common -P $SshPort '.\flycut-hk.tgz' ("${target}:" + $dest + '.tgz')
    if ($LASTEXITCODE -ne 0) {throw '上传失败，未执行切换。请检查 SSH 地址、端口、认证和 SFTP 服务。'}
    $cmd = 'set -eu; umask 077; mkdir {0}; cd {0}; echo ''{1}  {0}.tgz'' | sha256sum -c -; tar xzf {0}.tgz; rm -f {0}.tgz; exec bash ops/deploy.sh' -f $dest,$expected
    & $ssh @common -p $SshPort -tt $target $cmd
    if ($LASTEXITCODE -ne 0) {throw '部署没有成功结束。请查看上方信息。若连接中断，请先用 Status-Windows.cmd 查看是否有 pending 记录。'}
    Write-Host '从此电脑检查网站入口…' -ForegroundColor Cyan
    [Net.ServicePointManager]::SecurityProtocol = [Net.ServicePointManager]::SecurityProtocol -bor [Net.SecurityProtocolType]::Tls12
    $verified = $false
    for ($i=0; $i -lt 3; $i++) {
        $req = [Net.HttpWebRequest]::Create($site)
        $req.Method = 'GET'
        $req.Timeout = 9000
        $req.AllowAutoRedirect = $false
        $req.UseDefaultCredentials = $false
        $resp = $null
        try { $resp = $req.GetResponse() } catch [Net.WebException] { $resp = $_.Exception.Response }
        if ($null -ne $resp) {
            $verified = ($resp.Headers['X-FlyCut-Gateway'] -eq 'hk1')
            if ($publicDemo) {
                $verified = $verified -and ([int]$resp.StatusCode -eq 200) -and (-not $resp.Headers['WWW-Authenticate'])
            } else {
                $verified = $verified -and ([int]$resp.StatusCode -eq 401)
            }
            $resp.Close()
        }
        if ($verified) {break}
        Start-Sleep -Seconds 2
    }
    if (-not $verified) {
        Write-Warning '服务器内部检查通过，但当前电脑未验证外网入口。检查站点端口、浏览器和网络。必要时运行 Rollback-Windows.cmd。'
        exit 2
    }
    if ($publicDemo) {
        Write-Host '免登录演示入口检查通过。' -ForegroundColor Green
    } else {
        Write-Host '外网入口和登录保护检查通过。使用上面的 flycut 网站账户登录，请勿在网页输入 SSH 密码。' -ForegroundColor Green
    }
    Start-Process $site
    exit 0
} catch {
    Write-Host $_.Exception.Message -ForegroundColor Red
    exit 1
}
