"""Replay selected stages within an identical prepared batch to measure exposed costs."""

import json
import sys
import time
from pathlib import Path
from unittest.mock import patch

import torch

import fused
import structures
from dag import DAG
from renderer import Renderer


def main():
    assert fused.lib and structures._native_particles()
    torch.set_num_threads(1)
    data = torch.load(sys.argv[1], weights_only=True)
    plans = data["plans"][: data["mixed"]]
    draw = structures.structure
    add = DAG.add
    cache = {}
    lines = {}
    cases = [
        "",
        "stage:deform",
        "fracture",
        "branches",
        "tiles",
        "stage:deform fracture branches tiles",
    ]
    transforms = "--transforms" in sys.argv
    if transforms:
        cases = ["", "velocity:transform", "transform", "velocity:transform transform"]
    filename = "transforms.json" if transforms else "replay.json"
    if "--remaining" in sys.argv:
        filename = "remaining.json"
        ops = [
            "isocontour",
            "hybrid:relief",
            "gabor",
            "advect",
            "bundle",
            "transform",
            "velocity:transform",
        ]
        cases = ["", *ops, " ".join(ops)]
    targets = set(cases[1:-1])
    geometry = {"branches", "tiles", "fracture"}
    active = None

    def capture(g, s, n):
        if s["op"] in geometry and active is not None and active[1] == s["op"]:
            if s["op"] in skip:
                g.lines.extend(lines[active])
                return cache[active]
            value = draw(g, s, n)
            if warm:
                lines[active] = list(g.lines)
            return value
        return draw(g, s, n)

    def instrument(dag, op, run, *args, **kwargs):
        key = (dag.count, op)

        def execute(*inputs):
            nonlocal active
            active = key
            try:
                if op not in geometry and op in skip:
                    return cache[key]
                value = run(*inputs)
                if warm:
                    cache[key] = value
                return value
            finally:
                active = None

        return add(dag, op, execute if op in targets else run, *args, **kwargs)

    with (
        patch.object(DAG, "add", instrument),
        patch.object(structures, "structure", capture),
        Renderer("cuda", microbatch=16, cpu_workers=4) as r,
    ):
        warm = True
        skip = set()
        ref = r.render_prepared(plans)
        assert torch.equal(ref.cpu(), data["expected"][: len(plans)])
        warm = False
        assert targets == {k[1] for k in cache}
        results = {k: [] for k in cases}
        for i in range(3):
            for case in cases[:: (-1 if i == 1 else 1)]:
                skip = set(case.split())
                torch.cuda.synchronize()
                start = time.perf_counter()
                out = r.render_prepared(plans)
                torch.cuda.synchronize()
                elapsed = time.perf_counter() - start
                assert torch.equal(ref, out)
                results[case].append(elapsed)
                print(case, elapsed)
        Path(filename).write_text(json.dumps(results))


if __name__ == "__main__":
    main()
