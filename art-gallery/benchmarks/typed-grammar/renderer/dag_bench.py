"""Time prepared requests and record cross-program execution."""

import argparse
import json
import statistics
import time
from pathlib import Path

import torch

from renderer import Renderer


def run(args):
    data = torch.load(args.path, weights_only=True)
    if args.tensor_only:
        # Exclude only graphs using the three offloaded host loops. This
        # makes it possible to measure tensor grouping without CPU overlap.
        def uses_host(x):
            if isinstance(x, dict):
                return x.get("op") in ("growth", "flame", "physarum") or any(map(uses_host, x.values()))
            return isinstance(x, list) and any(map(uses_host, x))

        n = data["mixed"]
        keep = [i for i, plan in enumerate(data["plans"][:n]) if not uses_host(plan)]
        data["mixed"] = len(keep)
        keep.extend(range(n, len(data["plans"])))
        for key in ("names", "plans"):
            data[key] = [data[key][i] for i in keep]
        data["expected"] = data["expected"][keep]
    torch.set_num_threads(1)
    results = {}

    def sync():
        if args.device == "cuda":
            torch.cuda.synchronize()

    with Renderer(args.device, microbatch=args.microbatch, cpu_workers=args.workers) as r:
        n = data["mixed"]
        for name, part, repeats in [("simple", slice(n, None), 50), ("mixed", slice(n), 1)]:
            plans = data["plans"][part]
            trace = []
            r.trace = trace
            out = r.render_prepared(plans)
            sync()
            r.trace = None
            diff = (out.cpu().int() - data["expected"][part].int()).abs()
            mismatches = {
                k: [int(d.any(0).sum()), int(d.max())]
                for k, d in zip(data["names"][part], diff)
                if d.max()
            }
            print(name, "mismatches", mismatches, flush=True)
            timings = []
            if args.device == "cuda":
                torch.cuda.reset_peak_memory_stats()
            for _ in range(args.runs):
                sync()
                start = time.perf_counter()
                for _ in range(repeats):
                    check = r.render_prepared(plans)
                sync()
                timings.append((time.perf_counter() - start) * 1000 / repeats)
                assert torch.equal(check, out)
                print(name, timings[-1], flush=True)
            results[name] = dict(
                names=data["names"][part],
                times_ms=timings,
                trace=trace,
                mismatches=mismatches,
                images_per_second=len(plans) * 1000 / statistics.median(timings),
                peak_mib=torch.cuda.max_memory_allocated() / 2**20 if args.device == "cuda" else None,
            )
            args.output.write_text(
                json.dumps(
                    dict(
                        device=args.device,
                        workers=args.workers,
                        microbatch=args.microbatch,
                        results=results,
                    ),
                    indent=2,
                )
            )


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("path")
    parser.add_argument("output", type=Path)
    parser.add_argument("--device", default="cuda")
    parser.add_argument("--workers", type=int, default=4)
    parser.add_argument("--microbatch", type=int, default=16)
    parser.add_argument("--runs", type=int, default=3)
    parser.add_argument("--tensor-only", action="store_true")
    run(parser.parse_args())
