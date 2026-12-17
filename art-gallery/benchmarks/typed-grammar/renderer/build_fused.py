"""Build the CUDA renderer for the active GPU without linking against libtorch."""

import os
import shutil
import subprocess
import tempfile
from pathlib import Path

import torch


def build():
    root = Path(__file__).resolve().parent
    compiler = (
        os.environ.get("NVCC") or shutil.which("nvcc") or "/usr/local/cuda/bin/nvcc"
    )
    major, minor = torch.cuda.get_device_capability()
    with tempfile.TemporaryDirectory(dir=root) as tmp:
        output = Path(tmp) / "_fused.so"
        subprocess.run(
            [
                compiler,
                "-O3",
                "--fmad=false",
                f"-arch=sm_{major}{minor}",
                "-shared",
                "-Xcompiler=-fPIC",
                str(root / "fused.cu"),
                "-o",
                str(output),
            ],
            check=True,
        )
        output.replace(root / output.name)


if __name__ == "__main__":
    build()
