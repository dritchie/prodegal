"""Rotate four configurations in the same warm CUDA renderer and CPU worker pool."""

import json
import os
import sys
import time
from pathlib import Path
from unittest.mock import patch

import torch

import fused
import structures
from renderer import Renderer


def main():
    assert structures._native_fracture() and hasattr(fused.lib, "mipmap")
    data = torch.load(sys.argv[1], weights_only=True)
    n = data["mixed"]
    plans = data["plans"][:n]
    ref = data["expected"][:n].cuda()
    torch.set_num_threads(1)
    if "--trees" in sys.argv:
        assert hasattr(structures._growth, "branches") and hasattr(
            fused.lib, "inverse_velocity"
        )
        geometry, sampling = "trees", "transforms"
    else:
        geometry, sampling = "fracture", "deform"
    if "--noise" in sys.argv:
        assert hasattr(fused.lib, "noise_sources")
        geometry, sampling = "noise", "gabor"
    modes = ["previous", geometry, "both", sampling]
    switches = [geometry, sampling]
    if "--fields" in sys.argv:
        assert hasattr(structures._growth, "contours") and hasattr(
            fused.lib, "advect_field"
        )
        switches = ["contours", "bundle", "advect"]
        modes = ["previous", *switches, "both"]
    timings = {key: [] for key in modes}
    with Renderer("cuda", microbatch=16, cpu_workers=4) as renderer:
        for i in range(len(modes) + 1):
            for mode in modes:
                flags = {
                    f"PRODEGAL_DISABLE_{key.upper()}": ""
                    if mode in ("both", key)
                    else "1"
                    for key in switches
                }
                with patch.dict(os.environ, flags):
                    torch.cuda.synchronize()
                    start = time.perf_counter()
                    out = renderer.render_prepared(plans)
                    torch.cuda.synchronize()
                    elapsed = time.perf_counter() - start
                assert torch.equal(out, ref), mode
                if i:
                    timings[mode].append(elapsed)
                    print(mode, elapsed)
            modes = modes[1:] + modes[:1]
    Path("paired.json").write_text(json.dumps(timings))


if __name__ == "__main__":
    main()
