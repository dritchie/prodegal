"""Time first and repeated mixed renders with identical simulation inputs."""

import json
import sys
import time
from contextlib import ExitStack
from pathlib import Path

import torch

import fused
import structures
from renderer import Renderer


def main():
    assert fused.lib and structures._native_particles()
    torch.set_num_threads(1)
    data = torch.load(sys.argv[1], weights_only=True)
    n = data["mixed"]
    plans = data["plans"][:n]
    ref = data["expected"][:n].cuda()
    configs = sys.argv[2:] or [
        "process-4",
        "thread-4",
        "thread-2",
        "thread-6",
        "thread-8",
    ]
    results = {
        "names": data["names"][:n],
        "first": {},
        "warm": {k: [] for k in configs},
    }

    def render(r, start):
        out = r.render_prepared(plans)
        torch.cuda.synchronize()
        elapsed = time.perf_counter() - start
        assert torch.equal(out, ref)
        return elapsed

    # Warm CUDA and imports before measuring any executor startup.
    with Renderer("cuda", cpu_workers=4, cpu_backend="thread") as r:
        render(r, time.perf_counter())
    with ExitStack() as stack:
        pool = {}
        for name in configs:
            backend, workers = name.split("-")
            torch.cuda.synchronize()
            start = time.perf_counter()
            r = Renderer(
                "cuda", microbatch=16, cpu_workers=int(workers), cpu_backend=backend
            )
            pool[name] = stack.enter_context(r)
            results["first"][name] = render(r, start)
            print("first", name, results["first"][name])
        for _ in range(10 if len(configs) == 2 else max(5, len(configs))):
            for name in configs:
                torch.cuda.synchronize()
                elapsed = render(pool[name], time.perf_counter())
                results["warm"][name].append(elapsed)
                print(name, elapsed)
            configs = configs[1:] + configs[:1]
            Path("pool.json").write_text(json.dumps(results))


if __name__ == "__main__":
    main()
