"""Build the local diagnostic report from Endymion's prepared 32-program run."""

import json
import sys
from pathlib import Path
from statistics import median

src = Path(sys.argv[1])
out = Path(__file__).resolve().parents[3] / "dist/renderer-bottlenecks"
out.mkdir(exist_ok=True)
data = {
    k: json.loads((src / (k + ".json")).read_text())
    for k in ("post", "summary_post", "trace", "control", "marks")
}
control = data["control"]["results"]["mixed"]
p = data["post"]
s = data["summary_post"]
assert control["names"] == p["names"] == data["trace"]["names"]
assert (
    control["mismatches"] == p["diff"] == data["trace"]["diff"] == {"85-0193": [8, 2]}
)
assert len(p["trials"]) == 30 and len(p["names"]) == 32
(out / "results.json").write_text(json.dumps(data, indent=1))
wall = median(control["times_ms"]) / 1000
cases = {}
for t in p["trials"]:
    cases.setdefault(t["skip"], []).append(t["seconds"])
assert len(cases) == 10 and all(len(v) == 3 for v in cases.values())
base = median(cases[""])
rows = ""
for k, v in sorted(cases.items(), key=lambda item: median(item[1])):
    m = median(v)
    saved = median(a - b for a, b in zip(cases[""], v, strict=True))
    fraction = median(1 - b / a for a, b in zip(cases[""], v, strict=True))
    rows += f"""<tr><td>{k.replace(" ", " + ") or "Full render"}</td><td>{m:.3f}</td>
<td>{min(v):.3f} – {max(v):.3f}</td><td>{saved:+.3f}</td>
<td><meter max="{base}" value="{max(0, saved)}"></meter> {fraction:.1%}</td></tr>"""
marks = data["marks"]
assert marks["diff"] == p["diff"] and marks["names"] == p["names"]
assert len(marks["trials"]) == 9
for k in ("", "filaments", "filaments fluid reaction deposition"):
    v = [t["seconds"] for t in marks["trials"] if t["skip"] == k]
    if not k:
        baseline = v
    saved = median(a - b for a, b in zip(baseline, v, strict=True))
    fraction = median(1 - b / a for a, b in zip(baseline, v, strict=True))
    rows += f"""<tr><td>{k.replace(" ", " + ") or "Full render · follow-up"}</td><td>{median(v):.3f}</td>
<td>{min(v):.3f} – {max(v):.3f}</td><td>{saved:+.3f}</td>
<td><meter max="{base}" value="{max(0, saved)}"></meter> {fraction:.1%}</td></tr>"""
ops = ""
for op, (count, ms) in sorted(s["ops"].items(), key=lambda item: -item[1][1])[:12]:
    ops += f"<tr><td>{op}</td><td>{count:,}</td><td>{ms:.1f}</td><td>{ms * 1000 / count:.2f}</td></tr>"
trace = data["trace"]["trials"][0]["seconds"]
total = sum(x[0] for x in s["ops"].values())
(out / "index.html").write_text(f"""<!doctype html><meta charset=utf-8>
<meta name=viewport content="width=device-width, initial-scale=1"><title>Renderer bottlenecks</title>
<style>
body{{max-width:900px;margin:5vw auto;padding:0 20px;background:#faf9f5;color:#172e31;font:17px/1.55 system-ui}}
h1,h2{{line-height:1.1;letter-spacing:-.035em;margin:1.4em 0 .5em}} h1{{font-size:clamp(32px,5vw,54px)}}
a,small{{color:#006963}}a{{margin-right:18px}}div{{overflow:auto}}
table{{width:100%;font-size:15px;font-variant-numeric:tabular-nums;border-collapse:collapse}}
th,td{{text-align:right;padding:9px;border-bottom:1px solid #cad4cf;white-space:nowrap}}
td:first-child,th:first-child{{text-align:left}}meter{{width:80px}}strong{{color:#006963}}
</style>
<nav><a href="/">Gallery</a><a href="/renderer-growth/">Native growth</a><a href="results.json">Raw results</a></nav>
<h1>Where the batch spends time</h1>
<small>ENDYMION · RTX 3090 · 200 W LIMIT · 32 MIXED PROGRAMS</small>
<p><strong>{wall:.3f} seconds per batch · {32 / wall:.2f} images/s</strong> in the uninstrumented control.
Three warm runs, four worker processes, up to four threads per growth job and 16 lanes per tensor dispatch.
Timing covers prepared plans through synchronized CUDA output. It excludes decoding and reward scoring.</p>
<p>The previous native-growth control took 6.70 s. No renderer code changed between measurements.
The source of this run-to-run variation is unresolved. Use the paired measurements below for prioritization.</p>
<h2>Start with filament paths</h2>
<p>Filaments generated 30% of kernel launches. Skipping the whole treatment saved 0.52–1.76 s across three rounds.
First isolate path integration from rasterization, then test a fused CUDA loop for sampled velocity fields.
Keep stroke order and check subpixel coverage against the JavaScript reference. Next test fluid pressure projection and deposition sampling.
Recheck worker overlap after each change.</p>
<h2>How much could each change save?</h2>
<p>We replayed saved intermediate values from this batch and measured the whole render again.
Savings include changes in scheduling and overlap. They are optimistic estimates and cannot be added.
Savings are medians of differences and percentages paired within each round. The instrumented baseline had a median of {base:.3f} s. Small differences within run variation are inconclusive.</p>
<div><table><tr><th>Replayed work</th><th>Median s</th><th>Range s</th><th>Saved s</th><th>Share saved</th></tr>{rows}</table></div>
<p>Worker replay skips queueing, worker computation and result transport. Input preparation and final rendering still run.
Solver replay skips the entire batched solver call. The final three rows use a separate follow-up baseline. Filament replay advances the shared random stream and supplies saved stroke masks. All 39 outputs matched the normal warm render byte for byte.
Against JavaScript, 31 of 32 matched exactly. The existing difference in 85-0193 covers eight pixels with a maximum channel error of 2/255.</p>
<h2>CUDA launch activity</h2>
<p>Nsight Systems recorded {total:,} kernels. At least one kernel was running for {s["busy_ms"] / 1000:.3f} s
of the {trace:.3f} s traced batch ({s["busy_ms"] / 1000 / trace:.1%}). Profiling adds overhead.
Gaps include transfers, host work and waits. This measures time with kernels in flight, not GPU occupancy.</p>
<div><table><tr><th>Dispatch at launch</th><th>Kernels</th><th>Kernel ms</th><th>Mean µs</th></tr>{ops}</table></div>
<p>Top twelve dispatches by total kernel duration. CUDA runtime correlation IDs connect launches to kernels.
Dispatch ranges extend to the next dispatch and can include asynchronous worker finalization.
The raw data includes worker timelines as [operation, program index, submission, start, finish, receipt] in seconds from batch start.</p>
""")
