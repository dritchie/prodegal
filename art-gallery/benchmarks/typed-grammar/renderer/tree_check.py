"""Ordered native geometry and CUDA transform regression checks."""

import os
import sys
from unittest.mock import patch

import torch

import fused
import spatial
import structures
from kernels import rng


def geometry():
    torch.manual_seed(411)
    torch.set_num_threads(1)
    field = torch.rand((96, 96), dtype=torch.float64).T
    for seed, guide in [(0, 0.5), (0xFFFFFFFF, field), (17, 1.0)]:
        at = structures.reader(guide)
        array = structures._host_array(guide)
        for probability in (0.0, 0.5, 1.0):
            tile = {
                "gridSize": 11,
                "strokeWidth": 0.002,
                "guideInfluence": 0.34,
                "connectionProbability": probability,
            }
            expected = list(structures.tiles(tile, rng(seed), at))
            actual = structures._growth.tiles(tile, seed, array)
            assert expected == actual, (seed, probability)
        for cap, children, spacing in [(10, 0, 0), (300, 2, 0.07), (400, 3, 0.03)]:
            spec = {
                "startX": 0.5,
                "startY": 0.5,
                "attractorCount": 320,
                "iterations": 26,
                "maxPoints": cap,
                "maxChildren": children,
                "minForkSpacing": spacing,
                "flowInfluence": 0.1,
                "removalDistance": 0.017,
                "attractionRadius": 0.25,
                "stepLength": 0.025,
                "upwardBias": 0.1,
                "baseWidth": 0.001,
                "thicknessScale": 0.002,
            }
            vx = structures.reader(field)

            def velocity(x, y, vx=vx):
                return vx(x, y), 0.125

            expected = list(structures.branches(spec, rng(seed), at, velocity))
            actual = structures._growth.branches(
                spec, seed, array, field.numpy(), 0.125
            )
            assert expected == actual, (seed, cap, len(expected), len(actual))
    print("18 native geometry cases matched")


def cuda():
    torch.manual_seed(913)
    modes = [
        "mirrorX",
        "mirrorY",
        "mirrorXY",
        "rotate",
        "dihedral",
        "brick",
        "tile",
        "glide",
        *sorted(spatial.STRUCTURED),
    ]
    for n in (31, 96):
        image = torch.rand((n, n, 3), dtype=torch.float64, device="cuda")
        assert fused.transforms_enabled(image)
        for mode in modes:
            spec = {"mode": mode, "angle": 0.23}
            if n == 31:
                spec["boundary"] = "transparent"

            def run(s=spec, a=image):
                return (
                    spatial.resample(a, s),
                    spatial.resample(a[..., 0], s),
                    *spatial.vectors(a[..., 1], a[..., 2], s),
                )

            with patch.dict(os.environ, PRODEGAL_DISABLE_TRANSFORMS="1"):
                ref = run()
            for i, (a, b) in enumerate(zip(ref, run(), strict=True)):
                torch.testing.assert_close(
                    a,
                    b,
                    rtol=0,
                    atol=0,
                    equal_nan=True,
                    msg=lambda m, k=(mode, n, i): f"{k} {m}",
                )
    print("28 CUDA transform cases matched")


if __name__ == "__main__":
    geometry()
    if "--cuda" in sys.argv:
        with torch.cuda.stream(torch.cuda.Stream()):
            cuda()
