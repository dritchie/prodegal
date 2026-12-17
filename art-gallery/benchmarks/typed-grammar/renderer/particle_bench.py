"""Compare ordered worker grids, then alternate implementations on one CUDA batch."""

import json
import os
import sys
import time
from pathlib import Path

import torch

import fused
import structures
from renderer import Renderer


def simulate(mode, *args):
    os.environ["PRODEGAL_DISABLE_PARTICLES"] = "1" if mode == "python" else ""
    assert structures._native_particles() == (mode != "python")
    result = structures._host_simulation(*args)
    if mode == "verify":
        os.environ["PRODEGAL_DISABLE_PARTICLES"] = "1"
        other = structures._host_simulation(*args)
        assert result.tobytes() == other.tobytes(), args[0]["op"]
    return result


class Workers:
    def __init__(self, pool):
        self.pool = pool
        self.mode = "verify"
        self.jobs = []

    def submit(self, fn, *args):
        if fn is structures._host_simulation:
            self.jobs.append(args[0]["op"])
            return self.pool.submit(simulate, self.mode, *args)
        return self.pool.submit(fn, *args)

    def shutdown(self):
        self.pool.shutdown()


def main():
    assert fused.lib
    data = torch.load(sys.argv[1], weights_only=True)
    torch.set_num_threads(1)
    n = data["mixed"]
    plans = data["plans"][:n]
    result = {"names": data["names"][:n], "python": [], "native": []}
    # simulate() changes the particle switch in each isolated worker.
    with Renderer("cuda", microbatch=16, cpu_workers=4, cpu_backend="process") as r:
        r.pool = Workers(r.pool)
        ref = r.render_prepared(plans)
        assert torch.equal(ref.cpu(), data["expected"][:n])
        result["verified"] = r.pool.jobs.copy()
        print(result["verified"])
        for i in range(4):
            for mode in ["python", "native"] if i % 2 == 0 else ["native", "python"]:
                r.pool.mode = mode
                torch.cuda.synchronize()
                start = time.perf_counter()
                out = r.render_prepared(plans)
                torch.cuda.synchronize()
                elapsed = time.perf_counter() - start
                assert torch.equal(out, ref)
                print(mode, elapsed)
                result[mode].append(elapsed)
                Path("particles.json").write_text(json.dumps(result))


if __name__ == "__main__":
    main()
