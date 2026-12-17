"""Interleaved control and fused renders of the same prepared plans."""

import json
import sys
import time
from pathlib import Path

import torch

import fused
from renderer import Renderer


def main():
    data = torch.load(sys.argv[1], weights_only=True)
    torch.set_num_threads(1)
    lib = fused.lib
    assert lib
    n = data["mixed"]
    results = {"names": data["names"], "mixed": n, "runs": []}
    with Renderer("cuda", microbatch=16, cpu_workers=4) as r:
        for part, s in [("simple", slice(n, None)), ("mixed", slice(n))]:
            refs = {}
            for i in range(4):
                for mode in ["eager", "fused"] if i % 2 == 0 else ["fused", "eager"]:
                    fused.lib = lib if mode == "fused" else None
                    torch.cuda.synchronize()
                    start = time.perf_counter()
                    out = r.render_prepared(data["plans"][s])
                    torch.cuda.synchronize()
                    elapsed = time.perf_counter() - start
                    if i == 0:
                        refs[mode] = out
                        diff = (out.cpu().int() - data["expected"][s].int()).abs()
                        mismatch = {
                            k: [int(d.any(0).sum()), int(d.max())]
                            for k, d in zip(data["names"][s], diff, strict=True)
                            if d.max()
                        }
                        results[part + "_" + mode] = mismatch
                        print(part, mode, mismatch)
                    else:
                        assert torch.equal(refs[mode], out)
                        print(part, mode, elapsed)
                        results["runs"].append(
                            {"part": part, "mode": mode, "seconds": elapsed}
                        )
                    Path("paired.json").write_text(json.dumps(results))


if __name__ == "__main__":
    main()
