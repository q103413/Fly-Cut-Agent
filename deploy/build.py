"""Build the Windows deployment kit from a committed Git tree, excluding private runtime data."""
import argparse
import hashlib
import io
import ipaddress
from pathlib import Path
import subprocess
import tarfile
import zipfile

ROOT = Path(__file__).resolve().parent.parent


def windows(text, encoding="utf-8-sig"):
    return text.replace("\r\n", "\n").replace("\n", "\r\n").encode(encoding)


def build(host, output, *, browser=False, takeover_nginx=False, caddy_archive=None, http_only=False, public_demo=False):
    if public_demo and (browser or not http_only):
        raise ValueError('Public demo requires Node and --http-only')
    target = str(ipaddress.IPv4Address(host))
    archive = subprocess.check_output(
        ["git", "archive", "--format=tar", "HEAD"], cwd=ROOT
    )
    windows_files = {}
    buf = io.BytesIO()
    with tarfile.open(fileobj=io.BytesIO(archive)) as source, \
            tarfile.open(fileobj=buf, mode="w:gz") as bundle:
        if browser:
            from browser_kit import add_browser
            windows_files = add_browser(source, bundle, target, takeover_nginx, caddy_archive)
        else:
            add_node(source, bundle, target, windows_files, http_only)
            if http_only:
                bundle.addfile(tarfile.TarInfo("ops/http-only"))
                windows_files["client.ps1"] = windows_files["client.ps1"].replace(
                    "$site = 'https://", "$site = 'http://"
                )
                if public_demo:
                    bundle.addfile(tarfile.TarInfo("ops/public-demo"))
                    windows_files["client.ps1"] = windows_files["client.ps1"].replace(
                        "$publicDemo = $false", "$publicDemo = $true"
                    )
                    windows_files["guide.txt"] = f"""FlyCut 免登录演示站 http://{target}/
完整解压后，先用 Status-Windows.cmd 核对主机和容器。部署需要 SSH 管理权限。
Deploy-Windows.cmd 会停止旧版 FlyCut 和已识别的 AI Studio 服务，保留容器和卷。
仅开放 TCP 80，任何人均可直接上传、剪辑和下载。请勿上传敏感内容。
演示站只使用内置剪辑。刷新后作品列表清空，文件约两小时后自动清理。
需要回退时运行 Rollback-Windows.cmd。请核实恢复的网站及端口。
"""
    release = buf.getvalue()
    digest = hashlib.sha256(release).hexdigest()
    client = windows_files["client.ps1"].replace("ARCHIVE_HASH", digest).replace("@@EXTRA_STOP@@", "")
    output.parent.mkdir(parents=True, exist_ok=True)
    with zipfile.ZipFile(output, "w", compression=zipfile.ZIP_DEFLATED) as z:
        z.writestr("FlyCut-HK/flycut-hk.tgz", release)
        z.writestr("FlyCut-HK/FlyCut-HK.ps1", windows(client))
        z.writestr("FlyCut-HK/使用说明.txt", windows(windows_files["guide.txt"]))
        for mode in ["Deploy", "Rollback", "Status"]:
            cmd = rf'''@echo off
setlocal
title FlyCut HK - {mode}
pushd "%~dp0" || exit /b 1
chcp 65001 >nul
"%SystemRoot%\System32\WindowsPowerShell\v1.0\powershell.exe" -NoProfile -NoLogo -ExecutionPolicy Bypass -File ".\FlyCut-HK.ps1" -Action {mode}
set "result=%errorlevel%"
popd
pause
exit /b %result%
'''
            z.writestr("FlyCut-HK/" + mode + "-Windows.cmd", windows(cmd, "ascii"))
    print(output, digest)



def add_node(source, bundle, target, windows_files, http_only=False):
    for member in source:
        if not member.isfile():
            continue
        name = member.name
        if Path(name).name in {"models.json", "internal.key", "web-password", ".env"}:
            raise ValueError("Remove private configuration from tracked files first")
        data = source.extractfile(member).read()
        if name.startswith("deploy/"):
            short = name[len("deploy/"):]
            data = data.replace(b"@@TARGET_IP@@", target.encode("ascii"))
            if http_only and short == "guide.txt":
                continue
            if short == "http-guide.txt":
                if not http_only:
                    continue
                short = "guide.txt"
            if short in {"client.ps1", "guide.txt"}:
                windows_files[short] = data.decode("utf-8")
                continue
            if short.startswith("ops/"):
                dest = short
            elif short in {"Dockerfile", ".dockerignore", "health.mjs"}:
                dest = "app/" + short
            else:
                continue
        else:
            if name == "public/index.html":
                if b'data-hosted="false"' not in data:
                    raise ValueError("Cannot set hosted web UI")
                data = data.replace(b'data-hosted="false"', b'data-hosted="true"')
            dest = "app/" + ("README-local.md" if name == "README.md" else name)
        info = tarfile.TarInfo(dest)
        info.mode = 0o755 if dest.endswith(".sh") else 0o644
        info.size = len(data)
        bundle.addfile(info, io.BytesIO(data))



if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--host", required=True, help="Target IPv4 address")
    parser.add_argument("--public-demo", action="store_true", help="Passwordless HTTP demo with temporary media")
    parser.add_argument("--http-only", action="store_true", help="Node only: plain HTTP on port 80 without TLS")
    parser.add_argument("--browser", action="store_true", help="Package the Go gateway and browser renderer for Linux x86-64")
    parser.add_argument("--take-over-nginx", action="store_true", help="Also stop the nginx Docker container publishing the old website")
    parser.add_argument("--caddy-archive", type=Path, help="Use a local copy of the pinned Caddy release tarball")
    args = parser.parse_args()
    if args.public_demo and not args.http_only:
        parser.error("--public-demo requires --http-only")
    if not args.browser and (args.take_over_nginx or args.caddy_archive):
        parser.error("--take-over-nginx and --caddy-archive require --browser")
    if args.http_only and args.browser:
        parser.error("WebCodecs requires a secure context on a remote site")
    name = "FlyCut-HK-Go.zip" if args.browser else "FlyCut-HK-Deploy.zip"
    if args.public_demo:
        name = "FlyCut-HK-Demo.zip"
    build(args.host, ROOT / "dist" / name, browser=args.browser, public_demo=args.public_demo,
          http_only=args.http_only, takeover_nginx=args.take_over_nginx, caddy_archive=args.caddy_archive)
