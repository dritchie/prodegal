"""Compare CUDA noise with eager PyTorch before and after normalization."""

import os
from unittest.mock import patch

import torch

import batch_ops
import fused
import kernels
import structures


def check(fn, *args):
    with patch.dict(os.environ, PRODEGAL_DISABLE_NOISE="1", PRODEGAL_DISABLE_GABOR="1"):
        expected = fn(*args)
    actual = fn(*args)
    torch.testing.assert_close(actual, expected, atol=0, rtol=0, equal_nan=True)


def run():
    torch.manual_seed(523)
    device = torch.device("cuda")
    assert fused.noise_enabled(device) and fused.noise_enabled(device, gabor=True)

    def draw(n):
        return torch.rand(n, n, device=device, dtype=torch.float64).T

    seeds = [0, 17, -1, 0x80000000, 0xFFFFFFFF]
    for basis in ["value", "perlin"]:
        for n, octaves in [(31, 1), (96, 5), (192, 12), (420, 3)]:
            x, y = draw(n) * 50 - 25, draw(n) * 50 - 25
            spec = {
                "basis": basis,
                "octaves": octaves,
                "persistence": 0.57,
                "lacunarity": 2.12,
            }
            for seed in seeds:
                check(kernels.fbm, x, y, seed, spec)
            for op in ["fbm", "ridged", "noise"]:
                specs = [
                    {
                        **spec,
                        "op": op,
                        "seed": seed,
                        "frequency": i + 3.15,
                        "lacunarity": 2.01 + i * 0.07,
                        "persistence": 0.33 + i * 0.09,
                    }
                    for i, seed in enumerate(seeds)
                ]
                check(batch_ops.procedural, specs, [], device, (n, basis, octaves))
    print("40 raw fields and 24 five-lane noise batches matched")
    guide = draw(96)
    vel = draw(96) - 0.5, draw(96) - 0.5
    for n in [31, 96, 192, 420]:
        x, y = draw(n) * 2 - 0.5, draw(n) * 2 - 0.5
        for i, seed in enumerate(seeds):
            s = {
                "seed": seed,
                "cellFrequency": i + 4.7,
                "orientation": -0.77,
                "guideInfluence": 0.55,
                "flowInfluence": 0.33,
                "envelopeFalloff": 4.1,
                "carrierFrequency": 9.8,
            }
            with patch.object(structures, "norm", lambda a: a):
                check(structures.gabor, s, guide, vel, x, y)
            check(structures.gabor, s, guide, vel, x, y)
    print("20 raw and normalized Gabor fields matched")


if __name__ == "__main__":
    with torch.cuda.stream(torch.cuda.Stream()):
        run()
