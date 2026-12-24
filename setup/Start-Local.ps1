#requires -Version 5.1
$ErrorActionPreference = 'Stop'
try {
    . (Join-Path $PSScriptRoot 'Tools.ps1')
    $root = Split-Path -Parent $PSScriptRoot
    Set-Location -LiteralPath $root
    if (-not (Test-Path -LiteralPath (Join-Path $root 'server.mjs') -PathType Leaf)) {
        throw 'Please extract the entire FlyCut ZIP before starting.'
    }
    $tools = Join-Path $root '.tools'
    $nodeBin = Join-Path $tools $FlyCutNode.Name
    $mediaBin = Join-Path (Join-Path $tools $FlyCutMedia.Name) 'bin'

    Write-Host 'FlyCut | 检查本地运行环境。首次启动时会自动下载缺少的组件，请保持联网。'
    if (-not (Test-FlyCutNode)) {
        $env:Path = "$nodeBin;$env:Path"
        if (-not (Test-FlyCutNode)) {
            Install-FlyCutTool $FlyCutNode $tools
            if (-not (Test-FlyCutNode)) { throw 'Node.js 22+ is required.' }
        }
    }
    if (-not (Test-FlyCutMedia)) {
        $env:Path = "$mediaBin;$env:Path"
        if (-not (Test-FlyCutMedia)) {
            Install-FlyCutTool $FlyCutMedia $tools
            if (-not (Test-FlyCutMedia)) { throw 'FFmpeg with libx264 and FFprobe are required.' }
        }
    }

    $env:FFMPEG_PATH = (Get-Command ffmpeg.exe -CommandType Application | Select-Object -First 1).Source
    $env:FFPROBE_PATH = (Get-Command ffprobe.exe -CommandType Application | Select-Object -First 1).Source
    $nodeExe = (Get-Command node.exe -CommandType Application | Select-Object -First 1).Source
    Write-Host 'FlyCut | 启动中。使用期间请保留此窗口，按 Ctrl+C 退出。'
    & $nodeExe server.mjs --open
    exit $LASTEXITCODE
} catch {
    Write-Host ('FlyCut | 启动失败。' + $_.Exception.Message) -ForegroundColor Red
    Write-Host '请检查网络和项目目录写入权限。也可以手动安装 Node.js 22+、FFmpeg（含 libx264）和 FFprobe，再重新启动。'
    exit 1
}
