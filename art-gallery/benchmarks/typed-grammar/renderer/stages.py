"""Attribute a separate replay to coarse renderer stages, with optional NVTX ranges."""

import argparse
import inspect
import json
import time
from collections import defaultdict
from contextlib import contextmanager
from functools import wraps
from pathlib import Path

import torch

import graph
import paint
import raster
import solvers
import structures
from renderer import Renderer


@contextmanager
def stage(name):
    # Exclusive wall time. Asynchronous CUDA work may finish in a later stage.
    with torch.cuda.nvtx.range(name):
        start = time.perf_counter()
        parent = stack[-1] if stack else None
        stack.append(name)
        try:
            yield
        finally:
            elapsed = (time.perf_counter() - start) * 1000
            stack.pop()
            times[name] += elapsed
            if parent:
                times[parent] -= elapsed


def instrument(module, name):
    original = getattr(module, name)

    @wraps(original)
    def wrapped(*a, **kw):
        with stage(name):
            result = original(*a, **kw)
            return list(result) if inspect.isgenerator(result) else result

    setattr(module, name, wrapped)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("path")
    parser.add_argument("names", nargs="*")
    args = parser.parse_args()
    torch.set_num_threads(1)
    data = torch.load(args.path, weights_only=True)
    renderer = Renderer("cuda")
    renderer.render_prepared(data["plans"][data["mixed"] :])
    torch.cuda.synchronize()
    for module, names in [
        (structures, "grow branches fracture flame physarum contours tiles gabor"),
        (raster, "geometry paint_marks"),
        (solvers, "fluids reactions depositions"),
        (paint, "marks"),
        (graph, "distance"),
    ]:
        for name in names.split():
            instrument(module, name)
    stack = []
    results = {}
    torch.cuda.cudart().cudaProfilerStart()
    for i, name in enumerate(data["names"][: data["mixed"]]):
        if args.names and name not in args.names:
            continue
        times = defaultdict(float)
        with torch.cuda.nvtx.range(name), stage("other"):
            got = renderer.render_prepared([data["plans"][i]])
            torch.cuda.synchronize()
        if not torch.equal(got.cpu()[0], data["expected"][i]):
            print("RGB mismatch", name, flush=True)
        results[name] = times
        print(name, sorted(times.items(), key=lambda p: -p[1])[:3], flush=True)
    torch.cuda.cudart().cudaProfilerStop()
    Path("stages.json").write_text(json.dumps(results, indent=2))
