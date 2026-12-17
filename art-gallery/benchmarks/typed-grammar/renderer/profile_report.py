"""Build the local CUDA review from the two baselines and instrumented replays."""

import json
import statistics
import sys
from pathlib import Path

from PIL import Image

source = Path(sys.argv[1])
out = Path(__file__).resolve().parents[3] / "dist" / "renderer-profile"
out.mkdir(exist_ok=True)
data = {k: json.loads((source / f"{k}.json").read_text()) for k in ["cuda", "cpu", "stages", "summary"]}
cuda, cpu, stages, trace = data.values()
n = cuda["mixed"]
assert [r["name"] for r in cuda["rows"]] == [r["name"] for r in cpu["rows"]]
assert set(stages) == {r["name"] for r in cuda["rows"][:n]}
html = """<!doctype html><meta charset=utf-8><meta name=viewport content="width=device-width, initial-scale=1">
<title>Renderer profile · Endymion</title>
<style>
body{background:#111717;color:#ecf0ee;margin:auto;padding:36px 5vw 90px;max-width:980px;font:16px/1.55 system-ui}
nav{display:flex;gap:24px;flex-wrap:wrap}a{color:#94dbc5;text-underline-offset:4px}p{color:#c1ceca;max-width:76ch}
h1{font-size:clamp(34px,6vw,58px);letter-spacing:-.04em;line-height:1.1;margin-bottom:14px}h2{margin:36px 0 6px}
section{overflow-x:auto}table{width:100%;border-collapse:collapse;font-variant-numeric:tabular-nums}
td,th{text-align:right;padding:8px;white-space:nowrap;border-bottom:1px solid #354241}
td:first-child,th:first-child{text-align:left}th{color:#a2b2ad;font-weight:500}
.bar{height:10px;background:#23302e;min-width:120px}.bar i{display:block;background:#e7b26d;height:100%}
img{max-width:100%;height:auto}small{color:#a2b2ad}summary{cursor:pointer}details{margin-top:24px}
</style><nav><a href="/">Gallery</a><a href="/renderer-audit/">CPU parity</a><a href="/graph-training/">Training review</a><a href="results.json">Measurements</a></nav>
<h1>Rendering on Endymion</h1><p>This is the original baseline. <a href="/renderer-dag/">See cross-graph batching results</a>.</p>
<p>RTX 3090 · 200 W limit · Core i9-11900F · PyTorch 2.9.1+cu126 · 192 × 192 RGB</p>
<h2>Prepared graph throughput</h2>
<p>32 programs drawn from 814 saved survivors with Python random seed 42. The separate fast batch includes all eight eligible programs. The mixed batch uses two microbatches of 16. Only the fast path batches compatible operations across graphs.</p>
<section><table><tr><th>Batch</th><th>CPU ms</th><th>CUDA ms</th><th>CUDA images/s</th><th>Speedup</th><th>Peak MiB</th></tr>"""
for key, label in [("mixed_batch", "Mixed · 32"), ("fast_batch", "Fast · 8")]:
    a, b = [r[key] for r in (cpu, cuda)]
    t, u = [statistics.median(s["times_ms"]) for s in (a, b)]
    html += f"<tr><td>{label}</td><td>{t:,.2f}</td><td>{u:,.2f}</td><td>{b['images_per_second']:,.2f}</td><td>{t / u:.2f}×</td><td>{b['peak_mib']:.1f}</td></tr>"
html += """</table></section><p>Median of three warm trials. Fast trials average 50 calls. CUDA synchronizes at trial boundaries. Timings exclude decoding, loading, transfer of results to the host, rewards and training. Peak memory counts active PyTorch tensor allocations. CPU and CUDA baselines ran concurrently as separate processes with one PyTorch CPU thread each. They share host resources.</p>"""
totals = {}
for row in stages.values():
    for key, value in row.items():
        totals[key] = totals.get(key, 0) + value
total = sum(totals.values())
html += """<h2>Where the mixed replay spends time</h2>
<p>A separate instrumented CUDA replay measures exclusive host wall time. Asynchronous GPU work can finish in a later stage. Other includes dispatch, final synchronization, transforms and shading.</p>
<table><tr><th>Stage</th><th></th><th>Seconds</th><th>Share</th></tr>"""
for key, val in sorted(totals.items(), key=lambda x: -x[1]):
    html += f'<tr><td>{key}</td><td><div class=bar><i style="width:{100 * val / total}%"></i></div></td><td>{val / 1000:.3f}</td><td>{100 * val / total:.2f}%</td></tr>'
html += "</table>"
slow = sorted(stages, key=lambda k: stages[k].get("grow", 0), reverse=True)[:2]
html += f"""<h2>Optimization priorities</h2>
<p>Growth alone used {totals["grow"] * 100 / total:.1f}% of the mixed replay. The two most expensive growth workloads, {slow[0]} and {slow[1]}, accounted for {sum(stages[k]["grow"] for k in slow) / total * 100:.1f}% of all stage time just in that loop. Both start from contours. Three sampled programs use seeded growth, compared with 49 of the full 814, so the cost of another batch can vary substantially.</p>
<ol><li>Compile the CPU growth loop and its spatial neighbor search. Preserve neighbor order, double precision and subdivision order. Parallelize independent graphs, with a bounded queue feeding the GPU.</li>
<li>Compile the serial flame and Physarum updates. Avoid simultaneous agent updates that change the simulated trail.</li>
<li>Batch compatible simulation steps across graphs. Test fused pressure projection and stencil kernels after remeasuring the CPU improvements.</li></ol>
<p>One stage replay overlapped briefly with separate diagnostics. Use the uninstrumented batch trials above for throughput. These timings cover saved survivors. The rollout distribution may differ.</p>"""
kernels = trace["kernels"]
html += f"""<h2>CUDA execution</h2><p>Nsight Systems recorded {kernels["count"]:,} kernel launches with {kernels["ms"] / 1000:.2f} s of summed kernel duration across both sets, averaging {kernels["ms"] * 1000 / kernels["count"]:.2f} µs per launch. The trace includes separate per-graph synchronization and profiler overhead. Summed durations are not GPU utilization.</p>"""
if (source / "probe.json").exists():
    probe = json.loads((source / "probe.json").read_text())
    data["probe"] = probe
    med = probe["medians_ms"]
    html += f"""<h2>Fluid solver experiment</h2>
    <p>For a fixed 96 × 96 fluid simulation from {probe["name"]} with {probe["iterations"]} iterations, CUDA Graph replay took {med["replay"]:.2f} ms versus {med["eager"]:.2f} ms in eager mode, a {med["eager"] / med["replay"]:.1f}× speedup. All five output grids matched exactly. Medians cover seven paired trials after warmup. Capture took {probe["capture_ms"]:.1f} ms. Reuse across varying seeds, iteration counts and controls requires additional work.</p>"""
html += "<h2>Pixel comparison</h2>"
if any(r["name"] == "85-0193" and r["changed"] == 8 for r in cuda["rows"]):
    html += """<p>In a separate diagnostic for 85-0193, the cached input fields and velocities agreed between CPU and CUDA. Replaying the filament operation on identical inputs reproduced a coverage difference at 219 grid positions. Stroke values agreed exactly. The discrepancy survives final RGB quantization at eight pixels. Full-corpus CUDA parity remains unverified.</p>"""
for result in (cpu, cuda):
    changed = [r for r in result["rows"] if r["changed"]]
    html += f"<p>{result['device'].upper()} matched JavaScript exactly on {len(result['rows']) - len(changed)} of {len(result['rows'])} individual programs.</p>"
    for row in changed:
        name = row["name"]
        image = f"{result['device']}-{name}"
        html += f"""<p><a href="/graph-training/{name}.json">{name}</a> differs at {row["changed"]} pixels by at most {row["maximum"]} levels out of 255. Left to right are the reference, rendered image and absolute difference amplified 100×.</p>"""
        if (source / f"{image}.raw").exists():
            Image.frombytes("RGB", (576, 192), (source / f"{image}.raw").read_bytes()).save(
                out / f"{image}.png"
            )
            html += f'<img src="{image}.png" width=576 height=192 alt="Reference, output and amplified difference">'
(out / "results.json").write_text(json.dumps(data, indent=2) + "\n")
html += """<h2>Individual replays</h2><p>Single synchronized calls in milliseconds. The last eight rows are the fast batch. The first use of some operators includes initialization. Kernel counts come from a separate trace.</p>
<section><table><tr><th>Graph</th><th>CPU ms</th><th>CUDA ms</th><th>Kernels</th><th>Kernel ms</th><th>Changed pixels</th></tr>"""
for a, b in zip(cpu["rows"], cuda["rows"]):
    name = b["name"]
    k = trace["graphs"][name]["kernels"]
    html += f'<tr><td><a href="/graph-training/{name}.json">{name}</a></td><td>{a["ms"]:,.2f}</td><td>{b["ms"]:,.2f}</td><td>{k["count"]:,}</td><td>{k["ms"]:,.2f}</td><td>{b["changed"]}</td></tr>'
(out / "index.html").write_text(html + "</table></section>")
