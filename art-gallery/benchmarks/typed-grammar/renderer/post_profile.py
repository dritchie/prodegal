"""Diagnostic only. Replay exact intermediate results on a fixed prepared batch."""

import json
import pickle
import sys
import time
from concurrent.futures import Future
from pathlib import Path

import torch

import paint
import solvers
from renderer import Renderer


def measured(fn, args):
    start = time.monotonic()
    value = fn(*args)
    return value, start, time.monotonic()


class Probe:
    def __init__(self, pool):
        self.pool = pool
        self.cache = {}
        self.skip = set()
        self.jobs = []
        self.capture = False
        self.current = None

    def append(self, dispatch):
        op, owners = dispatch
        self.owner = owners[0]
        if self.capture:
            if self.current:
                torch.cuda.nvtx.range_pop()
            torch.cuda.nvtx.range_push("dispatch/" + op)
            self.current = op

    def submit(self, fn, *args):
        spec = args[0]
        op = spec["op"]
        key = self.owner, pickle.dumps(spec)
        future = Future()
        if op in self.skip:
            future.set_result(self.cache[key])
            return future
        job = [op, self.owner, time.monotonic() - self.start]
        self.jobs.append(job)

        def done(f):
            try:
                value, start, end = f.result()
                job.extend(
                    [
                        start - self.start,
                        end - self.start,
                        time.monotonic() - self.start,
                    ]
                )
                if self.warm:
                    self.cache[key] = value
                future.set_result(value)
            except Exception as exc:  # noqa: BLE001 - propagate worker errors to the DAG
                future.set_exception(exc)

        self.pool.submit(measured, fn, args).add_done_callback(done)
        return future

    def wrap_marks(self, fn):
        def marks(spec, field, size, stream, velocity):
            if spec.get("treatment") != "filaments":
                return fn(spec, field, size, stream, velocity)
            key = self.owner, id(spec), size
            if "filaments" in self.skip:
                stream.advance(2 * spec["strokeCount"])
                return self.cache[key]
            result = fn(spec, field, size, stream, velocity)
            if self.warm:
                self.cache[key] = result
            return result

        return marks

    def wrap(self, op, fn):
        def kernel(specs, *args):
            if op in self.skip:
                return [self.cache[op, pickle.dumps(s)] for s in specs]
            results = fn(specs, *args)
            if self.warm:
                for s, result in zip(specs, results, strict=True):
                    self.cache[op, pickle.dumps(s)] = result
            return results

        return kernel


def main():
    import _growth  # ensure native extension installed

    print(_growth.__file__)
    torch.set_num_threads(1)
    data = torch.load(sys.argv[1], weights_only=True)
    n = data["mixed"]
    plans = data["plans"][:n]
    trace = "--trace" in sys.argv
    results = {"names": data["names"][:n], "trials": []}
    with Renderer("cuda", microbatch=16, cpu_workers=4) as r:
        pool = r.pool
        probe = Probe(pool)
        r.pool = r.trace = probe
        marks = "--marks" in sys.argv
        if marks:
            paint.marks = probe.wrap_marks(paint.marks)
        for op in ("fluid", "reaction", "deposition"):
            setattr(solvers, op + "s", probe.wrap(op, getattr(solvers, op + "s")))
        try:
            probe.warm = True
            probe.start = time.monotonic()
            ref = r.render_prepared(plans)
            diff = (ref.cpu().int() - data["expected"][:n].int()).abs()
            results["diff"] = {
                name: [int(d.any(0).sum()), int(d.max())]
                for name, d in zip(results["names"], diff)
                if d.max()
            }
            print(results["diff"], [j[0] for j in probe.jobs])
            probe.warm = False
            host = "growth flame physarum"
            gpu = "fluid reaction deposition"
            cases = [
                "",
                "flame",
                "physarum",
                "growth",
                host,
                "fluid",
                "reaction",
                "deposition",
                gpu,
                host + " " + gpu,
            ]
            if marks:
                cases = ["", "filaments", "filaments " + gpu]
            if marks and "--fields" in sys.argv:
                cases = ["", "filaments", "fluid", gpu, host, "filaments " + gpu]
            if "--workers" in sys.argv:
                cases = ["", "flame", "physarum", "flame physarum", host, gpu]
            for i in range(1 if trace else 3):
                for case in [""] if trace else cases[:: (-1 if i == 1 else 1)]:
                    probe.skip = set(case.split())
                    probe.jobs = []
                    torch.cuda.synchronize()
                    if trace:
                        torch.cuda.cudart().cudaProfilerStart()
                        probe.capture = True
                    probe.start = time.monotonic()
                    out = r.render_prepared(plans)
                    torch.cuda.synchronize()
                    elapsed = time.monotonic() - probe.start
                    if trace:
                        torch.cuda.nvtx.range_pop()
                        torch.cuda.cudart().cudaProfilerStop()
                    print(i, case, elapsed)
                    assert torch.equal(out, ref), case
                    results["trials"].append(
                        {"skip": case, "seconds": elapsed, "jobs": probe.jobs}
                    )
                    Path(
                        "trace.json"
                        if trace
                        else "marks.json"
                        if marks
                        else "post.json"
                    ).write_text(json.dumps(results))
        finally:
            r.pool = pool


if __name__ == "__main__":
    main()
