"""Create a portable reference batch locally and benchmark it without Node."""

import argparse
import json
import statistics
import time
from pathlib import Path

import torch

from renderer import Renderer

# The saved gallery changes over time. Retain the exact original draw
# (Random(42).sample on 814 sorted programs) and the eight simple controls.
MIXED = [
    "85-0254",
    "100-0218",
    "100-0047",
    "85-0426",
    "100-0567",
    "100-0514",
    "100-0473",
    "100-0282",
    "85-0421",
    "100-0198",
    "85-0319",
    "85-0425",
    "85-0100",
    "100-0169",
    "85-0171",
    "100-0872",
    "100-0060",
    "100-0058",
    "100-0177",
    "100-0454",
    "100-0489",
    "85-0028",
    "85-0193",
    "100-0051",
    "85-0126",
    "100-0416",
    "85-0384",
    "85-0274",
    "85-0357",
    "100-0862",
    "100-0461",
    "100-0941",
]
SIMPLE = ["100-0053", "100-0100", "100-0107", "100-0579", "100-0716", "100-0911", "85-0112", "85-0386"]


def prepare(path):
    from corpus import files
    from oracle import Oracle

    paths = {p.stem: p for p in files}
    names = MIXED + SIMPLE
    graphs = [json.loads(paths[name].read_text()) for name in names]
    with Oracle() as oracle:
        plans = oracle.prepare(graphs)
        refs = torch.stack([oracle.reference(g) for g in graphs])
    torch.save(
        dict(
            names=names,
            plans=plans,
            expected=refs.permute(0, 3, 1, 2).contiguous(),
            mixed=len(MIXED),
            total=len(files),
        ),
        path,
    )


def run(args):
    torch.set_num_threads(1)
    data = torch.load(args.path, map_location="cpu", weights_only=True)
    names, plans, n = data["names"], data["plans"], data["mixed"]
    cuda = args.device == "cuda"
    sync = torch.cuda.synchronize if cuda else lambda: None
    renderer = Renderer(args.device)

    def measure(batch, repeat):
        sync()
        start = time.perf_counter()
        for _ in range(repeat):
            result = renderer.render_prepared(batch)
        sync()
        return (time.perf_counter() - start) * 1000 / repeat, result

    results = dict(device=args.device, torch=str(torch.__version__), total=data["total"], mixed=n)
    if cuda:
        results["gpu"] = torch.cuda.get_device_name()
    measure(plans[n:], 3)
    if args.trace:
        torch.cuda.cudart().cudaProfilerStart()
    rows = []
    for i, (name, plan) in enumerate(zip(names, plans)):
        if args.trace:
            torch.cuda.nvtx.range_push(name)
        ms, out = measure([plan], 1)
        if args.trace:
            torch.cuda.nvtx.range_pop()
        diff = (out.cpu().int()[0] - data["expected"][i].int()).abs()
        row = dict(name=name, ms=ms, changed=int(diff.any(0).sum()), maximum=int(diff.max()))
        if row["changed"]:
            rgb = out.cpu()[0]
            strip = torch.cat([data["expected"][i], rgb, (diff * 100).clamp(0, 255).byte()], dim=2)
            Path(f"{args.device}-{name}.raw").write_bytes(
                strip.permute(1, 2, 0).contiguous().numpy().tobytes()
            )
        rows.append(row)
        print(row, flush=True)
    if args.trace:
        torch.cuda.cudart().cudaProfilerStop()
        return
    results["rows"] = rows
    for key, idx, repeats in [("mixed_batch", slice(n), 1), ("fast_batch", slice(n, None), 50)]:
        batch = plans[idx]
        if cuda:
            torch.cuda.reset_peak_memory_stats()
        timings = []
        for _ in range(args.runs):
            ms, out = measure(batch, repeats)
            timings.append(ms)
        diff = (out.cpu().int() - data["expected"][idx].int()).abs()
        stats = dict(
            times_ms=timings,
            images_per_second=len(batch) * 1000 / statistics.median(timings),
            changed=int(diff.any(1).sum()),
            maximum=int(diff.max()),
        )
        if cuda:
            stats["peak_mib"] = torch.cuda.max_memory_allocated() / 2**20
        results[key] = stats
        print(key, stats, flush=True)
    Path(args.device + ".json").write_text(json.dumps(results, indent=2) + "\n")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("path", type=Path)
    parser.add_argument("--prepare", action="store_true")
    parser.add_argument("--device", choices=["cuda", "cpu"], default="cuda")
    parser.add_argument(
        "--trace", action="store_true", help="NVTX ranges for an Nsight Systems capture"
    )
    parser.add_argument("--runs", type=int, default=3)
    args = parser.parse_args()
    if args.prepare:
        prepare(args.path)
    else:
        run(args)
