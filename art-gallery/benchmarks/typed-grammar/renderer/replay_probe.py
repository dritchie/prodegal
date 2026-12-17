"""Measure launch overhead on one fixed fluid graph. This is a diagnostic only."""

import json
import statistics
import sys
import time
from pathlib import Path

import torch

from solvers import fluid


def fluids(x):
    if isinstance(x, dict):
        if x.get("op") == "fluid":
            yield x
        for item in x.values():
            yield from fluids(item)
    elif isinstance(x, list):
        for item in x:
            yield from fluids(item)


def elapsed(fn):
    torch.cuda.synchronize()
    start = time.perf_counter()
    fn()
    torch.cuda.synchronize()
    return (time.perf_counter() - start) * 1000


def probe(data):
    spec = next(fluids(data["plans"][0]))

    def eager():
        return fluid(spec, "cuda")

    stream = torch.cuda.Stream()
    with torch.cuda.stream(stream):
        for _ in range(3):
            expected = eager()
    torch.cuda.synchronize()
    graph = torch.cuda.CUDAGraph()

    def capture():
        with torch.cuda.graph(graph, stream=stream):
            result = eager()
        return result

    start = time.perf_counter()
    actual = capture()
    torch.cuda.synchronize()
    setup = (time.perf_counter() - start) * 1000
    graph.replay()
    torch.cuda.synchronize()
    assert all(torch.equal(actual[k], x) for k, x in expected.items())
    timings = {"eager": [], "replay": []}
    for _ in range(7):
        timings["eager"].append(elapsed(eager))
        timings["replay"].append(elapsed(graph.replay))
    assert all(torch.equal(actual[k], x) for k, x in expected.items())
    result = dict(
        name=data["names"][0],
        iterations=spec["iterations"],
        capture_ms=setup,
        times_ms=timings,
        medians_ms={k: statistics.median(v) for k, v in timings.items()},
    )
    print(result)
    Path("probe.json").write_text(json.dumps(result, indent=2))


if __name__ == "__main__":
    probe(torch.load(sys.argv[1], weights_only=True))
