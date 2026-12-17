"""Use the CUDA Graph experiment's varied inputs without enabling graph replay."""

import copy
import json
import os
import random
import sys
import time
from pathlib import Path
from unittest.mock import patch

import torch

import fused
import structures
from capture_fresh import vary
from renderer import Renderer


def main():
    torch.set_num_threads(1)
    assert hasattr(fused.lib, "noise_field") and structures.native_workers_enabled()
    data = torch.load(sys.argv[1], weights_only=True)
    n = data["mixed"]
    rng = random.Random(972)
    trials = []
    with Renderer("cuda", cpu_workers=4) as r:

        def render(plans, enabled):
            flag = "" if enabled else "1"
            with patch.dict(
                os.environ, PRODEGAL_DISABLE_NOISE=flag, PRODEGAL_DISABLE_GABOR=flag
            ):
                torch.cuda.synchronize()
                torch.cuda.reset_peak_memory_stats()
                start = time.perf_counter()
                result = r.render_prepared(plans)
                torch.cuda.synchronize()
                elapsed = (time.perf_counter() - start) * 1000
                peak = torch.cuda.max_memory_allocated()
                return result.cpu(), elapsed, peak

        for enabled in (False, True):
            assert torch.equal(
                render(data["plans"][:n], enabled)[0], data["expected"][:n]
            )
        for i in range(1, 11):
            ids = rng.sample(range(n if i % 2 else len(data["plans"])), n)
            plans = copy.deepcopy([data["plans"][k] for k in ids])
            vary(plans, i)
            pair = {
                flag: render(plans, flag)
                for flag in ([False, True] if i % 4 in (1, 2) else [True, False])
            }
            eager, t, mem = pair[False]
            actual, u, peak = pair[True]
            assert torch.equal(eager, actual), i
            changed = int((actual != data["expected"][ids]).flatten(1).any(1).sum())
            assert changed
            trials.append(
                {
                    "ids": ids,
                    "changed": changed,
                    "eager_ms": t,
                    "fused_ms": u,
                    "eager_bytes": mem,
                    "fused_bytes": peak,
                }
            )
            print(i, changed, t, u, mem, peak)
    Path("varied.json").write_text(json.dumps(trials))


if __name__ == "__main__":
    main()
