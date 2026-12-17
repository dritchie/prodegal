"""Build the CPU growth and particle extension in place using PyTorch's pybind11 headers."""

import os
import shlex
import subprocess
import sys
import sysconfig
import tempfile
from pathlib import Path

import torch


def build():
    here = Path(__file__).resolve().parent
    target = here / ("_growth" + sysconfig.get_config_var("EXT_SUFFIX"))
    flags = [
        "-std=c++17",
        "-shared",
        "-fPIC",
        "-O3",
        "-march=native",
        "-fvisibility=hidden",
        "-fno-fast-math",
        "-ffp-contract=off",
        "-fno-math-errno",
        "-I" + sysconfig.get_path("include"),
        "-I" + str(Path(torch.__file__).parent / "include"),
    ]
    if sys.platform == "darwin":
        flags += ["-undefined", "dynamic_lookup"]
    else:
        flags += ["-fopenmp"]
    with tempfile.TemporaryDirectory(dir=here) as tmp:
        output = Path(tmp) / target.name
        subprocess.run(
            [
                *shlex.split(os.environ.get("CXX", "c++")),
                *flags,
                str(here / "growth.cpp"),
                "-o",
                str(output),
            ],
            check=True,
        )
        output.replace(target)
    print(target)


if __name__ == "__main__":
    build()
