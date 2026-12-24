"""Package the editor, Go service and pinned Caddy binary. No server credentials."""
import hashlib
import io
import os
from pathlib import Path
import shutil
import subprocess
import tarfile
import tempfile
from urllib.request import urlopen

CADDY_URL = "https://github.com/caddyserver/caddy/releases/download/v2.11.9/caddy_2.11.9_linux_amd64.tar.gz"
CADDY_SHA = "5b8cb7faf8726a2028ad96a66e54e6e81e8f361bc6175e5d22bbd997cc5177fb"


def put(bundle, name, data, executable=False):
    info = tarfile.TarInfo(name)
    info.mode = 0o755 if executable else 0o644
    info.size = len(data)
    bundle.addfile(info, io.BytesIO(data))


def add_caddy(bundle, archive):
    if archive:
        data = archive.read_bytes()
    else:
        with urlopen(CADDY_URL, timeout=90) as response:
            data = response.read(32 * 1024 * 1024)
    if hashlib.sha256(data).hexdigest() != CADDY_SHA:
        raise ValueError("Unexpected Caddy archive checksum")
    with tarfile.open(fileobj=io.BytesIO(data), mode="r:gz") as caddy:
        for name in ("caddy", "LICENSE"):
            put(bundle, "edge/" + name, caddy.extractfile(name).read(), name == "caddy")


def add_browser(source, bundle, target, takeover_nginx, archive):
    add_caddy(bundle, archive)
    with tempfile.TemporaryDirectory() as temp:
        root = Path(temp)
        # Only use tracked regular files from git archive. Exclude local profiles,
        # desktop credentials, locally generated HTML and development caches.
        for item in source:
            if not item.isfile():
                continue
            path = root / item.name
            if (not path.resolve().is_relative_to(root.resolve()) or
                    path.name in {"models.json", "internal.key", "web-password", ".env"}):
                raise ValueError("Unsafe path in Git archive")
            path.parent.mkdir(parents=True, exist_ok=True)
            path.write_bytes(source.extractfile(item).read())
        npm = shutil.which("npm")
        go = shutil.which("go")
        if not npm or not go:
            raise RuntimeError("Install Node.js with npm and the Go toolchain before building")
        subprocess.run([npm, "ci", "--no-audit", "--no-fund", "--prefer-offline"], cwd=root, check=True)
        subprocess.run([npm, "run", "test:browser"], cwd=root, check=True)
        subprocess.run([go, "test", "./..."], cwd=root / "gateway", check=True)
        subprocess.run([go, "build", "-buildvcs=false", "-trimpath", "-ldflags=-s -w",
                        "-o", str(root / "flycut"), "."], cwd=root / "gateway", check=True,
                       env={**os.environ, "GOOS": "linux", "GOARCH": "amd64", "CGO_ENABLED": "0"})
        put(bundle, "app/flycut", (root / "flycut").read_bytes(), True)
        put(bundle, "ops/models.example.json", (root / "models.example.json").read_bytes())
        deploy = root / "deploy"
        for part, name in (("app", "browser"), ("edge", "edge")):
            put(bundle, part + "/Dockerfile", (deploy / ("Dockerfile." + name)).read_bytes())
        for name in ("restore.sh", "deploy.sh", "Caddyfile.in"):
            text = (deploy / "ops" / name).read_text(encoding="utf-8").replace("@@TARGET_IP@@", target)
            if name == "Caddyfile.in":
                text = text.replace("hk1", "hk-go1").replace(":32141", ":32142")
                text = text.replace("1073741824", "2097152").replace("request_body {", "encode zstd gzip\n\t\trequest_body {")
            put(bundle, "ops/" + name, text.encode(), name.endswith(".sh"))
        if takeover_nginx:
            put(bundle, "ops/take-over-nginx", b"nginx\n")
        options = "、发布网站端口的 nginx 容器" if takeover_nginx else ""
        def expand(name):
            return ((deploy / name).read_text(encoding="utf-8")
                    .replace("@@TARGET_IP@@", target).replace("@@EXTRA_STOP@@", options))
        client = expand("client.ps1").replace("'hk1'", "'hk-go1'")
        return {"client.ps1": client, "guide.txt": expand("browser-guide.txt")}
