"""Diagnostic CUDA Graph replay on changing inputs, scoped to one renderer thread."""

import json
import os
import random
import sys
import time
from collections import Counter
from contextlib import ExitStack
from pathlib import Path
from unittest.mock import patch

import torch

import fused
import kernels
import solvers
import structures
from renderer import Renderer

FBM = kernels.fbm
GABOR = structures.gabor
FLUID = solvers.fluid_steps
CONTROLS = (
    "cellFrequency",
    "orientation",
    "flowInfluence",
    "guideInfluence",
    "envelopeFalloff",
    "carrierFrequency",
)


class Probe:
    def __init__(self):
        self.cache = {}
        self.max_noise_elements = None
        self.stats = Counter()
        self.setup = []
        self.build = False
        self.verify = False
        self.active = set()

    def call(self, op, variant, fn, inputs):
        # Inputs are contiguous copies. Only static shapes and control flow
        # specialize the graph. Captured tensors must never escape un-cloned.
        key = (op, variant, tuple((tuple(x.shape), x.dtype) for x in inputs))
        if key not in self.cache:
            too_large = (
                op == "noise"
                and self.max_noise_elements is not None
                and inputs[0].numel() > self.max_noise_elements
            )
            if not self.build or len(self.cache) >= 48 or too_large:
                self.stats[op + " miss"] += 1
                return fn(*inputs)
            self.stats[op + " build"] += 1
            torch.cuda.synchronize()
            start = time.perf_counter()
            buffers = [x.contiguous().clone() for x in inputs]
            fn(*buffers)
            torch.cuda.synchronize()
            graph = torch.cuda.CUDAGraph()
            graph.capture_begin()
            try:
                result = fn(*buffers)
            finally:
                graph.capture_end()
            graph.replay()
            torch.cuda.synchronize()
            self.cache[key] = graph, buffers, result
            self.setup.append([str(key), 1000 * (time.perf_counter() - start)])
        else:
            self.stats[op + " hit"] += 1
            graph, buffers, result = self.cache[key]
            for dest, src in zip(buffers, inputs, strict=True):
                dest.copy_(src)
            graph.replay()
        outputs = tuple(x.clone() for x in result)
        if self.verify:
            for a, b in zip(outputs, fn(*inputs), strict=True):
                torch.testing.assert_close(a, b, atol=0, rtol=0)
        return outputs

    def noise(self, x, y, seed, s):
        if "noise" not in self.active or not torch.is_tensor(seed):
            return FBM(x, y, seed, s)
        octaves = max(1, min(12, round(s.get("octaves", 5))))
        basis = s.get("basis")

        def run(xx, yy, ss, lac, persistence):
            return (
                FBM(
                    xx,
                    yy,
                    ss,
                    {
                        "basis": basis,
                        "octaves": octaves,
                        "lacunarity": lac,
                        "persistence": persistence,
                    },
                ),
            )

        return self.call(
            "noise",
            (basis, octaves),
            run,
            (x, y, seed, s["lacunarity"], s["persistence"]),
        )[0]

    def gabor(self, s, guide, vel, x, y):
        if "gabor" not in self.active:
            return GABOR(s, guide, vel, x, y)
        params = x.new_tensor([s[k] for k in CONTROLS] + [s["seed"]])

        def run(g, u, v, i, j, p):
            values = dict(zip(CONTROLS, p[:-1].unbind(), strict=True))
            values["seed"] = p[-1].long()
            return (GABOR(values, g, (u, v), i, j),)

        return self.call("gabor", (), run, (guide, *vel, x, y, params))[0]

    def fluid(self, s, state, steps):
        if "fluid" not in self.active or not steps:
            return FLUID(s, state, steps)

        def run(u, v, z, dt, visc):
            return FLUID({"timeStep": dt, "viscosity": visc}, (u, v, z), steps)

        return self.call("fluid", steps, run, (*state, s["timeStep"], s["viscosity"]))


def main():
    torch.set_num_threads(1)
    assert fused.lib and structures.native_workers_enabled()
    data = torch.load(sys.argv[1], weights_only=True)
    n = data["mixed"]
    assert n == 32 and len(data["plans"]) == 40
    rng = random.Random(91)
    groups = [list(range(n))] + [rng.sample(range(40), n) for _ in range(5)]
    probe = Probe()
    prior = torch.cuda.current_stream()
    stream = torch.cuda.Stream()
    stream.wait_stream(prior)
    report = {"groups": groups, "names": data["names"], "trials": []}
    with ExitStack() as stack:
        # This experiment captures the eager operators even on new builds.
        stack.enter_context(
            patch.dict(
                os.environ, PRODEGAL_DISABLE_NOISE="1", PRODEGAL_DISABLE_GABOR="1"
            )
        )
        stack.enter_context(torch.cuda.stream(stream))
        stack.enter_context(patch.object(kernels, "fbm", probe.noise))
        stack.enter_context(patch.object(structures, "gabor", probe.gabor))
        stack.enter_context(patch.object(solvers, "fluid_steps", probe.fluid))
        r = stack.enter_context(Renderer("cuda", cpu_workers=4))

        def trial(mode, group, phase):
            plans = [data["plans"][i] for i in groups[group]]
            probe.active = set(mode.split())
            probe.stats.clear()
            torch.cuda.synchronize()
            start = time.perf_counter()
            out = r.render_prepared(plans)
            torch.cuda.synchronize()
            elapsed = time.perf_counter() - start
            assert torch.equal(out.cpu(), data["expected"][groups[group]]), (
                mode,
                group,
            )
            row = {
                "phase": phase,
                "mode": mode,
                "group": group,
                "ms": elapsed * 1000,
                "counts": dict(probe.stats),
            }
            print(phase, mode, group, round(elapsed * 1000), dict(probe.stats))
            report["trials"].append(row)

        all_ops = "noise gabor fluid"
        trial("", 0, "warmup")
        before = torch.cuda.memory_allocated()
        probe.build = True
        trial(all_ops, 0, "capture")
        report["first_keys"] = len(probe.cache)
        report["first_bytes"] = torch.cuda.memory_allocated() - before
        probe.build = False
        probe.verify = True
        trial(all_ops, 1, "verify")
        probe.verify = False
        for i in range(1, 6):
            for mode in ["", all_ops] if i % 2 else [all_ops, ""]:
                trial(mode, i, "frozen")
        probe.build = True
        for i in range(1, 6):
            trial(all_ops, i, "populate")
        probe.build = False
        report["keys"] = len(probe.cache)
        report["bytes"] = torch.cuda.memory_allocated() - before
        report["setup"] = probe.setup
        modes = ["", "noise", "gabor", "fluid", all_ops]
        for i in range(6):
            for mode in modes:
                trial(mode, i, "steady")
            modes = modes[1:] + modes[:1]
            Path("capture.json").write_text(json.dumps(report))


if __name__ == "__main__":
    main()
