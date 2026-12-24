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


def build(host, output):
    target = str(ipaddress.IPv4Address(host))
    archive = subprocess.check_output(
        ["git", "archive", "--format=tar", "HEAD"], cwd=ROOT
    )
    windows_files = {}
    buf = io.BytesIO()
    with tarfile.open(fileobj=io.BytesIO(archive)) as source, \
            tarfile.open(fileobj=buf, mode="w:gz") as bundle:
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

    release = buf.getvalue()
    digest = hashlib.sha256(release).hexdigest()
    client = windows_files["client.ps1"].replace("ARCHIVE_HASH", digest)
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


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--host", required=True, help="Target IPv4 address")
    args = parser.parse_args()
    build(args.host, ROOT / "dist" / "FlyCut-HK-Deploy.zip")
