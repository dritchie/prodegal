"""Compare batch boundaries, cooperative lookahead and paired scheduling."""

import copy
import json
import random
import sys
import time
from pathlib import Path
from unittest.mock import patch

import torch

import dag
import fused
import structures
from capture_fresh import vary
from renderer import Renderer


def paired(r, batches):
    for i in range(0, len(batches), 2):
        batch = batches[i : i + 2]
        out = r.render_prepared([plan for part in batch for plan in part])
        yield from out.split([len(part) for part in batch])


def measure(r, mode, batches, refs):
    waited = []
    original = dag.wait

    def timed(*args, **kwargs):
        start = time.perf_counter()
        result = original(*args, **kwargs)
        waited.append(time.perf_counter() - start)
        return result

    if mode == "serial":
        outputs = map(r.render_prepared, batches)
    elif mode == "lookahead":
        outputs = r.render_batches(batches)
    else:
        outputs = paired(r, batches)
    torch.cuda.synchronize()
    torch.cuda.reset_peak_memory_stats()
    results = []
    arrivals = []
    with patch.object(dag, "wait", timed):
        start = time.perf_counter()
        for out in outputs:
            torch.cuda.synchronize()
            arrivals.append(time.perf_counter() - start)
            results.append(out)
        elapsed = time.perf_counter() - start
    peak = torch.cuda.max_memory_allocated()
    for actual, expected in zip(results, refs, strict=True):
        assert torch.equal(actual.cpu(), expected)
    row = {
        "mode": mode,
        "seconds": elapsed,
        "arrivals": arrivals,
        "wait": sum(waited),
        "peak": peak,
    }
    print(mode, elapsed, arrivals[0], sum(waited), peak)
    return row


def main():
    torch.set_num_threads(1)
    assert fused.lib and structures.native_workers_enabled()
    data = torch.load(sys.argv[1], weights_only=True)
    n = data["mixed"]
    size = int(sys.argv[2])
    rng = random.Random(398)
    groups = [rng.sample(range(n), n) for i in range(4)]
    groups = [g[i : i + size] for g in groups for i in range(0, n, size)]
    batches = [copy.deepcopy([data["plans"][i] for i in group]) for group in groups]
    for i, batch in enumerate(batches):
        vary(batch, i * size // n + 1)
    results = {"groups": groups, "names": data["names"], "trials": []}
    with Renderer("cuda", cpu_workers=4) as r:
        original = (
            data["plans"][i : i + size] for i in range(0, len(data["plans"]), size)
        )
        assert torch.equal(
            torch.cat(list(r.render_batches(original))).cpu(), data["expected"]
        )
        refs = [r.render_prepared(b).cpu() for b in batches]
        results["changed"] = sum(
            int((ref != data["expected"][ids]).flatten(1).any(1).sum())
            for ref, ids in zip(refs, groups, strict=True)
        )
        modes = ["serial", "lookahead", "paired"]
        for _ in range(3):
            for mode in modes:
                results["trials"].append(measure(r, mode, batches, refs))
                Path(f"stream{size}.json").write_text(json.dumps(results))
            modes = modes[1:] + modes[:1]


if __name__ == "__main__":
    main()
