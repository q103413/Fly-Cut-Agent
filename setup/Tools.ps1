# Windows PowerShell 5.1. Pin both the release and the hash. No external package manager.
$FlyCutNode = @{
    Name = 'node-v24.14.0-win-x64'
    Uri = 'https://nodejs.org/dist/v24.14.0/node-v24.14.0-win-x64.zip'
    Sha256 = '313fa40c0d7b18575821de8cb17483031fe07d95de5994f6f435f3b345f85c66'
    Files = @('node.exe', 'LICENSE')
}
$FlyCutMedia = @{
    Name = 'ffmpeg-9.1-essentials_build'
    Uri = 'https://github.com/GyanD/codexffmpeg/releases/download/9.1/ffmpeg-9.1-essentials_build.zip'
    Sha256 = 'b9bbbb3acece000cbeec994f856649354e52c773807841e78908374b24d658fd'
    Files = @('bin/ffmpeg.exe', 'bin/ffprobe.exe', 'LICENSE')
}

function Install-FlyCutTool {
    param([hashtable]$Package, [string]$ToolsDirectory)

    $architecture = $env:PROCESSOR_ARCHITECTURE
    if ($env:PROCESSOR_ARCHITEW6432) { $architecture = $env:PROCESSOR_ARCHITEW6432 }
    if ($architecture -ne 'AMD64') {
        throw 'Automatic installation requires Windows x64. Install Node.js 22+, FFmpeg (libx264) and FFprobe on PATH first.'
    }
    Add-Type -AssemblyName System.IO.Compression.FileSystem
    [Net.ServicePointManager]::SecurityProtocol = [Net.ServicePointManager]::SecurityProtocol -bor [Net.SecurityProtocolType]::Tls12
    [void][IO.Directory]::CreateDirectory($ToolsDirectory)
    $zip = Join-Path $ToolsDirectory ([Guid]::NewGuid().ToString() + '.zip')
    $web = New-Object Net.WebClient
    $web.Headers['User-Agent'] = 'FlyCut-Local/1.0'
    try {
        Write-Host ('Downloading ' + $Package.Name + ' ...')
        Write-Host $Package.Uri
        for ($attempt = 1; $attempt -le 2; $attempt++) {
            try {
                $web.DownloadFile($Package.Uri, $zip)
                break
            } catch {
                if ($attempt -ge 2) { throw }
                Start-Sleep -Seconds 2
            }
        }
        $actualHash = (Get-FileHash -LiteralPath $zip -Algorithm SHA256).Hash
        if ($actualHash -ne $Package.Sha256) {
            throw ('SHA256 validation failed for ' + $Package.Name + '. No files extracted.')
        }
        $archive = [IO.Compression.ZipFile]::OpenRead($zip)
        try {
            foreach ($file in $Package.Files) {
                $entryName = $Package.Name + '/' + $file
                $entry = $archive.GetEntry($entryName)
                if ($null -eq $entry) { throw "Missing ZIP entry: $entryName" }
                $target = Join-Path $ToolsDirectory $entryName
                [void][IO.Directory]::CreateDirectory([IO.Path]::GetDirectoryName($target))
                [IO.Compression.ZipFileExtensions]::ExtractToFile($entry, $target, $true)
            }
        } finally {
            $archive.Dispose()
        }
    } finally {
        $web.Dispose()
        if (Test-Path -LiteralPath $zip) { Remove-Item -LiteralPath $zip -Force }
    }
}

function Test-FlyCutNode {
    try {
        $node = Get-Command node.exe -CommandType Application -ErrorAction Stop | Select-Object -First 1
        $version = & $node.Source --version
        return ($LASTEXITCODE -eq 0 -and $version -match '^v([0-9]+)\.' -and [int]$Matches[1] -ge 22)
    } catch { return $false }
}

function Test-FlyCutMedia {
    try {
        $probe = Get-Command ffprobe.exe -CommandType Application -ErrorAction Stop | Select-Object -First 1
        $encode = Get-Command ffmpeg.exe -CommandType Application -ErrorAction Stop | Select-Object -First 1
        $probeVersion = & $probe.Source -version
        if ($LASTEXITCODE -ne 0 -or -not $probeVersion) { return $false }
        $encoders = & $encode.Source -hide_banner -encoders
        return ($LASTEXITCODE -eq 0 -and [bool]($encoders -match '\s+libx264\s+'))
    } catch { return $false }
}
