"""Replay a frozen CUDA Graph cache with changed seeds, parameters and batch order."""

import copy
import json
import os
import random
import sys
import time
from contextlib import ExitStack
from pathlib import Path
from unittest.mock import patch

import torch

from capture_bench import Probe, fused, kernels, structures
from renderer import Renderer


def vary(node, offset):
    if isinstance(node, list):
        for v in node:
            vary(v, offset)
    if not isinstance(node, dict):
        return
    if node.get("op") in ("gabor", "fbm", "ridged", "noise", "fluid"):
        node["seed"] = (node.get("seed", 0) + offset * 7919) & 0xFFFFFFFF
        if node["op"] == "fluid":
            node["iterations"] = max(1, node["iterations"] + offset % 5 - 2)
        elif node["op"] == "gabor":
            node["orientation"] += offset * 0.03
        elif "frequency" in node:
            node["frequency"] *= 1 + offset * 0.002
    for v in node.values():
        vary(v, offset)


def main():
    torch.set_num_threads(1)
    assert fused.lib and structures.native_workers_enabled()
    data = torch.load(sys.argv[1], weights_only=True)
    n = data["mixed"]
    groups = [list(range(n))]
    rng = random.Random(972)
    for i in range(10):
        groups.append(rng.sample(range(n if i % 2 == 0 else len(data["plans"])), n))
    probe = Probe()
    preset = sys.argv[2] if len(sys.argv) > 2 else "fresh"
    assert preset in ("fresh", "small", "gabor")
    if preset == "small":
        probe.max_noise_elements = 192**2
    mode = "gabor" if preset == "gabor" else "noise gabor"
    report = {"groups": groups, "trials": []}
    stream = torch.cuda.Stream()
    stream.wait_stream(torch.cuda.current_stream())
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
        r = stack.enter_context(Renderer("cuda", cpu_workers=4))

        def render(plans, ops):
            probe.active = set(ops.split())
            probe.stats.clear()
            torch.cuda.synchronize()
            start = time.perf_counter()
            out = r.render_prepared(plans)
            torch.cuda.synchronize()
            return out.cpu(), (time.perf_counter() - start) * 1000, dict(probe.stats)

        plans = data["plans"][:n]
        for _ in range(2):
            assert torch.equal(render(plans, "")[0], data["expected"][:n])
        torch.cuda.empty_cache()
        before = torch.cuda.memory_reserved(), torch.cuda.mem_get_info()[0]
        probe.build = True
        out, report["capture_ms"], report["counts"] = render(plans, mode)
        assert torch.equal(out, data["expected"][:n])
        probe.build = False
        torch.cuda.empty_cache()
        report["extra_reserved"] = torch.cuda.memory_reserved() - before[0]
        report["free_drop"] = before[1] - torch.cuda.mem_get_info()[0]
        report["setup"] = probe.setup
        for i, ids in enumerate(groups[1:], 1):
            plans = copy.deepcopy([data["plans"][k] for k in ids])
            vary(plans, i)
            results = {}
            for op in ["", mode] if i % 4 in (1, 2) else [mode, ""]:
                results[op] = render(plans, op)
            eager, t, _ = results[""]
            actual, u, counts = results[mode]
            assert torch.equal(actual, eager), i
            changed = int((eager != data["expected"][ids]).flatten(1).any(1).sum())
            assert changed
            row = {
                "group": i,
                "changed": changed,
                "eager_ms": t,
                "replay_ms": u,
                "counts": counts,
            }
            print(row)
            report["trials"].append(row)
            Path(preset + ".json").write_text(json.dumps(report))
        probe.verify = True
        assert torch.equal(render(plans, mode)[0], eager)


if __name__ == "__main__":
    main()
