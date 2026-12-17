"""Compare fused and eager intermediate tensors on a non-default CUDA stream."""

from unittest.mock import patch

import torch

import fused
import paint
import solvers
from raster import paint_marks


def compare(fn, *args):
    with patch.object(fused, "lib", None):
        expected = fn(*args)
    actual = fn(*args)
    for a, b in zip(actual, expected, strict=True):
        torch.testing.assert_close(a, b, rtol=0, atol=0)


def check():
    assert fused.lib
    torch.manual_seed(421)
    for batch in (1, 3):

        def draw(n=96, batch=batch):
            return torch.rand(
                batch, n, n, device="cuda", dtype=torch.float64
            ).transpose(1, 2)

        u, v, d = draw() * 6 - 3, draw() * 6 - 3, draw()
        compare(solvers.project, u, v, 35)
        for fn, keys, state in [
            (solvers.fluid_steps, "timeStep viscosity", (u, v, d)),
            (
                solvers.reaction_steps,
                "diffusionA diffusionB killRate",
                (draw(), draw(), draw() * 0.05),
            ),
            (
                solvers.deposition_steps,
                "waterDiffusion pigmentDiffusion edgeDeposition minDeposition maxDeposition",
                (draw(), draw(), draw(), u * 100, v * 100, draw()),
            ),
        ]:
            params = {k: draw(1) * 0.1 for k in keys.split()}
            for steps in (1, 2, 5):
                compare(fn, params, state, steps)
        for influence in (0, 0.6):
            spec = {
                "treatment": "filaments",
                "strokeCount": 257,
                "steps": 17,
                "speedScale": 2.0,
                "fieldInfluence": influence,
                "strokeRadius": 1.3,
                "strokeOpacity": 0.35,
            }

            def marks(spec=spec, d=d, u=u, v=v):
                return paint.marks(
                    spec, d[0], 128, paint.MarkStream(157, "cuda"), (u[0], v[0])
                )

            compare(marks)
        z = draw().flatten()
        compare(paint_marks, z * 2, z * 3, z, torch.ones_like(z), 128, 0.00001, 1)
    print("All intermediate checks passed")


if __name__ == "__main__":
    with torch.cuda.stream(torch.cuda.Stream()):
        check()
