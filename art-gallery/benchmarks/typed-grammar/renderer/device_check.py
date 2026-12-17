"""Regression checks for the device boundary, with an optional CUDA run."""

import argparse
from contextlib import ExitStack
from unittest.mock import patch

import torch

from check import program
from hybrids import hybrid
from kernels import rng
from oracle import Oracle
from paint import MarkStream
from renderer import Renderer


def streams(device):
    # Check the variable-length random stream against the serial gallery rule.
    for seed in (0, 0xFFFFFFFF, 123456):
        serial = rng(seed)
        stream = MarkStream(seed, device)
        for count, threshold in [(1, 1.0), (7, 0.0), (16, 0.3), (257, 0.91), (2501, 0.45)]:
            selected = []
            for _ in range(count):
                x, y = next(serial), next(serial)
                if next(serial) <= threshold:
                    selected.append((x * 192, y * 192, next(serial)))
            field = torch.full((192, 192), threshold, dtype=torch.float64, device=device)
            x, y, _, radius = stream.dots(field, 192, count)
            assert x.device == field.device
            expected = x.new_tensor(selected).reshape(-1, 3)
            assert torch.equal(torch.stack([x, y, radius], 1), expected)
            xs, ys = stream.strokes(2)
            assert torch.equal(
                torch.stack([xs, ys], 1), xs.new_tensor([[next(serial), next(serial)] for _ in range(2)])
            )


def examples():
    a = dict(op="waves", seed=42, frequency=4)
    b = dict(op="gyroid", seed=71, frequency=7)
    flow = dict(op="directionField", field=a, turns=2.5, amount=0.7)
    g = program(a, "stipple", dotCount=4097)
    g["layers"].append(program(b, "filaments", flow=flow, strokeCount=90, steps=30)["layers"][0])
    g["layers"].append(program(b, "stipple", dotCount=1531)["layers"][0])
    yield g
    for op in ("traceFlow", "stipplePattern"):
        spec = dict(op=op, field=b, seed=15)
        if op == "traceFlow":
            spec.update(
                flow=dict(op="add", a=flow, b=dict(op="curl", field=b)), strokeCount=75, steps=27
            )
        else:
            spec.update(dotCount=5000)
        yield program(dict(op="patternChannel", source=spec, channel="coverage"))
    yield hybrid("guided")
    yield program(dict(op="deposition", seed=7, iterations=15))
    yield program(dict(op="transform", a=a, symmetry=dict(mode="hyperbolic", angle=0.24)))


def no_host_images(device):
    graphs = list(examples())
    with Oracle() as oracle:
        plans = oracle.prepare(graphs)
        expected = torch.stack([oracle.reference(g) for g in graphs])
    with ExitStack() as guard:
        # Catch explicit reads even when the test machine only has a CPU.
        for name in ("cpu", "numpy", "tolist", "item"):
            guard.enter_context(patch.object(torch.Tensor, name, side_effect=AssertionError(name)))
        got = Renderer(device).render_prepared(plans).permute(0, 2, 3, 1)
    assert got.device.type == torch.device(device).type
    diff = (got.cpu().int() - expected.int()).abs().flatten(1)
    print("Max RGB channel errors", diff.amax(1).tolist())
    assert diff.max() == 0


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--device", default="cpu")
    device = parser.parse_args().device
    torch.set_num_threads(2)
    streams(device)
    no_host_images(device)
