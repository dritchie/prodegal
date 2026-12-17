"""Exact checks for ordered contours, artwork bundles and advection."""

import itertools
import os
import sys
from unittest.mock import patch

import torch

import fused
import structures
from graph import Graph, gradient


def contours():
    assert hasattr(structures._growth, "contours")
    torch.manual_seed(271)
    cases = [
        torch.tensor(values, dtype=torch.float64).reshape(2, 2)
        for values in itertools.product([0.0, 0.5, 1.0], repeat=4)
    ]
    cases.extend(
        [
            torch.eye(5),
            torch.rand(128, 128, dtype=torch.float64).T,
            torch.randint(0, 3, (32, 32)).double() / 2,
            torch.tensor([[0.0, 0.0, 0.0], [0.0, 1.0, 0.0], [0.0, 0.0, 0.0]]),
        ]
    )
    for a in cases:
        with patch.dict(os.environ, PRODEGAL_DISABLE_CONTOURS="1"):
            expected = list(structures.contours(a, 0.5))
        assert list(structures.contours(a, 0.5)) == expected
    print(len(cases), "ordered contour grids matched")


def cuda():
    torch.manual_seed(271)
    g = Graph("cuda")

    def draw(n):
        return torch.rand((n, n), dtype=torch.float64, device="cuda").T

    u, v = draw(96) * 10 - 5, draw(96) * 10 - 5
    assert fused.fields_enabled(u) and fused.fields_enabled(u, advect=True)
    g.flow = lambda _: (u, v)
    for n, m in [(1, 1), (31, 64), (96, 96), (192, 96), (420, 192), (96, 192)]:
        a = draw(n)
        g.field = lambda _, size, z=a: z
        b = {
            "color": torch.stack([a, draw(n), draw(n)], -1),
            "height": draw(n),
            "coverage": draw(n),
        }
        with patch.dict(os.environ, PRODEGAL_DISABLE_BUNDLE="1"):
            ref = g.bundle({"images": []}, m, b.copy())
            dx, dy = gradient(a)
        result = g.bundle({"images": []}, m, b.copy())
        for key in ref:
            if key != "lines":
                torch.testing.assert_close(result[key], ref[key], rtol=0, atol=0)
        gx, gy = gradient(a)
        assert torch.equal(gx, dx) and torch.equal(gy, dy)
        for steps in (0, 1, 19):
            spec = {"op": "advect", "a": 0, "flow": 0, "stepSize": 0.37, "steps": steps}
            with patch.dict(os.environ, PRODEGAL_DISABLE_ADVECT="1"):
                expected = g.scalar(spec, n)
            torch.testing.assert_close(g.scalar(spec, n), expected, rtol=0, atol=0)
    print("6 bundles and gradient pairs, 18 advection cases matched")


if __name__ == "__main__":
    contours()
    if "--cuda" in sys.argv:
        with torch.cuda.stream(torch.cuda.Stream()):
            cuda()
