"""Compare native fracture and CUDA deformation with the eager implementations."""

import os
import sys
from unittest.mock import patch

import torch

import fused
import spatial
import structures
from kernels import rng


def fracture():
    assert structures._native_fracture()
    torch.manual_seed(187)
    torch.set_num_threads(1)
    spec = {
        "startMinX": 0.0,
        "startMaxX": 1.0,
        "startMinY": 0.0,
        "startMaxY": 1.0,
        "initialAngleMin": -3.14,
        "initialAngleMax": 3.14,
        "branchAngleMin": 0.3,
        "branchAngleMax": 1.3,
        "initialCracks": 17,
        "maxTips": 80,
        "iterations": 53,
        "turnRange": 0.55,
        "gradientStep": 0.017,
        "guideInfluence": 0.2,
        "stepLength": 0.016,
        "branchProbability": 0.25,
        "crackWidth": 0.003,
    }
    for seed, guide in [
        (0, 0.5),
        (0xFFFFFFFF, torch.rand(96, 96, dtype=torch.float64).T),
    ]:
        ref = list(structures.fracture(spec, rng(seed), structures.reader(guide)))
        got = structures._growth.fracture(spec, seed, structures._host_array(guide))
        assert got == ref
        for n in (65, 192, 256):
            with patch.dict(os.environ, PRODEGAL_DISABLE_FRACTURE="1"):
                expected = structures.regions(ref, n, "cpu")
            assert torch.equal(expected, structures.regions(got, n, "cpu"))
    print("Fracture segments and region maps matched")


def cuda():
    torch.manual_seed(7)

    def draw(n, c):
        return torch.rand(n, n, c, device="cuda", dtype=torch.float64).transpose(0, 1)

    driver = draw(96, 3)
    assert fused.deformation_enabled(driver)

    def warp(x, y):
        return spatial.deform(
            x,
            y,
            [
                {
                    "type": "flow",
                    "integrationSteps": 4,
                    "integrationDistance": 0.9,
                    "flow": 1,
                },
                {
                    "type": "curl",
                    "integrationSteps": 5,
                    "integrationDistance": 0.04,
                    "driver": 1,
                },
            ],
            lambda _: driver[..., 0],
            lambda _: driver[..., 1:].unbind(-1),
        )

    for n in (1, 31, 96, 192, 224, 256):
        a = draw(n, 7)
        for boundary in ("repeat", "mirror", "clamp", "transparent"):
            s = {"boundary": boundary}
            with patch.dict(os.environ, PRODEGAL_DISABLE_DEFORM="1"):
                ref = spatial.resample(a, s, warp)
            got = spatial.resample(a, s, warp)
            torch.testing.assert_close(
                got,
                ref,
                rtol=0,
                atol=0,
                msg=lambda m, n=n, boundary=boundary: f"{n} {boundary} {m}",
            )
    print("24 CUDA deformation grids matched")


if __name__ == "__main__":
    fracture()
    if "--cuda" in sys.argv:
        with torch.cuda.stream(torch.cuda.Stream()):
            cuda()
