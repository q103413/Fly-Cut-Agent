"""Install FlyCut's optional, offline speech recognizer outside the checkout."""
import hashlib
import os
from pathlib import Path
import subprocess
import sys
import venv
from urllib.request import urlopen
from shutil import copyfileobj

home = Path(os.environ.get("FLYCUT_SPEECH_DIR", Path.home()/".flycut-local"/"speech"))
venv.create(home/"venv", with_pip=True)
py = home/"venv"/("Scripts/python.exe" if os.name == "nt" else "bin/python")
subprocess.run([str(py), "-m", "pip", "install", "--only-binary=:all:", "setuptools==80.9.0",
                "ctranslate2==4.5.0", "faster-whisper==1.2.1", "opencc-python-reimplemented==0.1.7"], check=True)
folder = home/"small"
folder.mkdir(exist_ok=True)
base = "https://huggingface.co/Systran/faster-whisper-small/resolve/536b0662742c02347bc0e980a01041f333bce120/"
for filename in ["config.json","tokenizer.json","vocabulary.txt","model.bin"]:
    dest = folder/filename
    part = folder/(filename+".part")
    with urlopen(base+filename,timeout=120) as response, part.open("wb") as out:
        copyfileobj(response,out)
    if filename == "model.bin":
        with part.open("rb") as f:
            if hashlib.file_digest(f,"sha256").hexdigest() != "3e305921506d8872816023e4c273e75d2419fb89b24da97b4fe7bce14170d671":
                raise ValueError("Unexpected speech model file")
    part.replace(dest)
print("FlyCut speech ready")
