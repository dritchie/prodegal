"""Verify native particles against the original unnormalized float grids."""

import os
from unittest.mock import patch

import torch

import structures


def compare(fn, *args):
    with patch.dict(os.environ, PRODEGAL_DISABLE_PARTICLES="1"):
        expected = fn(*args)
    actual = fn(*args)
    assert actual.shape == expected.shape and actual.tobytes() == expected.tobytes()


def main():
    assert structures._native_particles()
    torch.manual_seed(5)
    torch.set_num_threads(1)
    field = torch.rand(96, 96, dtype=torch.float64).T
    for seed in (0, -31, 0xFFFFFFFF):
        flame = {
            "seed": seed,
            "transformScaleMin": 0.25,
            "transformScaleRange": 0.6,
            "transformTranslationRange": 1.4,
            "transformCount": 7,
            "viewScale": 1.8,
            "burnIn": 7,
            "samplesPerPixel": 3,
            "guideBase": 0.4,
        }
        compare(structures._flame_grid, flame, field, 65)
        compare(structures._flame_grid, flame, field - 0.9, 65)
        assert not structures._flame_grid(flame, -1.5, 65).any()
        flame["transforms"] = [
            {"angle": i, "scale": 0.6, "variation": i, "x": 0.1, "y": -0.2}
            for i in range(4)
        ]
        compare(structures._flame_grid, flame, 0.25, 33)
        trail = {
            "seed": seed,
            "sensorDistance": 11.7,
            "guideInfluence": 0.8,
            "sensorAngle": 0.47,
            "randomTurning": 0.32,
            "turnAngle": 0.4,
            "speed": 1.2,
            "flowInfluence": 0.9,
            "depositAmount": 0.35,
            "trailDiffusion": 0.73,
            "trailRetention": 0.95,
            "agentCount": 731,
        }
        for steps in (0, 1, 8, 13):
            trail["iterations"] = steps
            compare(structures._trail_grid, trail, field, (field - 0.5, 0.5 - field.T))
            compare(structures._trail_grid, trail, 0.5, (0.0, 0.0))
    print("33 particle grids matched byte for byte")


if __name__ == "__main__":
    main()
