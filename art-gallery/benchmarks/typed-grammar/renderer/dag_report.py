"""Compare the original CUDA profile with three dag_bench runs."""

import json
import statistics
import sys
from collections import defaultdict
from html import escape
from pathlib import Path

dist = Path(__file__).resolve().parents[3] / "dist"
out = dist / "renderer-dag"
out.mkdir(exist_ok=True)
source = Path(sys.argv[1])
previous = json.loads((dist / "renderer-profile/results.json").read_text())["cuda"]
runs = {k: json.loads((source / f"{k}.json").read_text()) for k in ("result", "width1", "width16")}
(out / "results.json").write_text(json.dumps(runs, indent=1) + "\n")
current = runs["result"]["results"]
mixed = current["mixed"]
small = runs["width1"]["results"]["mixed"]
wide = runs["width16"]["results"]["mixed"]
assert mixed["names"] + current["simple"]["names"] == [r["name"] for r in previous["rows"]]
assert small["names"] == wide["names"]
assert runs["width1"]["workers"] == runs["width16"]["workers"] == 0
assert not small["mismatches"] and not wide["mismatches"]


def median(row):
    return statistics.median(row["times_ms"])


def table(a, b, l, r):
    html = "<section><table><tr><th>Run</th><th>Median time</th><th>Images/s</th><th>Peak MiB</th><th>Speedup</th></tr>"
    for name, row in [(l, a), (r, b)]:
        html += f"<tr><td>{name}</td><td>{median(row) / 1000:.3f} s</td><td>{row['images_per_second']:.3f}</td><td>{row['peak_mib']:.1f}</td><td>{median(a) / median(row):.2f}×</td></tr>"
    return html + "</table></section>"


groups = defaultdict(list)
owners = set()
for op, ids in mixed["trace"]:
    if len(set(ids)) > 1:
        groups[op].append(ids)
        if op != "rgb" and not op.startswith("blend:"):
            owners.update(ids)
html = """<!doctype html><html lang=en><meta charset=utf-8><meta name=viewport content="width=device-width, initial-scale=1">
<title>Cross-graph execution · Endymion</title><style>
body{background:#111717;color:#ecf0ee;margin:auto;padding:36px 5vw 90px;max-width:980px;font:16px/1.55 system-ui}
nav{display:flex;gap:24px;flex-wrap:wrap}a{color:#94dbc5;text-underline-offset:4px}p{color:#c1ceca;max-width:75ch}
h1{font-size:clamp(34px,6vw,56px);letter-spacing:-.04em;line-height:1.1;margin-bottom:14px}h2{margin:36px 0 6px}
section{overflow-x:auto}table{width:100%;border-collapse:collapse;font-variant-numeric:tabular-nums}
td,th{text-align:right;padding:8px;white-space:nowrap;border-bottom:1px solid #354241}
td:first-child,th:first-child{text-align:left}th{color:#a2b2ad;font-weight:500}
.bar{height:9px;background:#23302e;min-width:110px}.bar i{display:block;background:#94dbc5;height:100%}
</style><nav><a href="/">Gallery</a><a href="/renderer-audit/">CPU parity</a><a href="/renderer-profile/">Baseline</a><a href="results.json">Traces and timings</a></nav>
<h1>Cross-graph execution</h1>
<p>Endymion · NVIDIA RTX 3090 · PyTorch 2.9.1 · 192 × 192 RGB · synchronized CUDA trials</p>
<h2>32 saved programs in one request</h2>
<p>The graph IDs and prepared inputs are identical to the original seeded sample. The new run shares ready operations across the entire request, limits each tensor call to 16 lanes and uses four CPU workers for growth, flame and Physarum.</p>"""
html += table(previous["mixed_batch"], mixed, "Original renderer", "Shared DAG + workers")
html += """<p>Three warm trials per configuration. Times exclude the decoder, worker startup, reward model and training. Peak memory counts active PyTorch allocations. The original baseline shared the host with a CPU comparison. The runs differ in both scheduling and CPU parallelism.</p>
<h2>What does tensor batching alone save?</h2>
<p>This comparison keeps the scheduler and programs fixed and disables CPU workers. It includes all 15 programs in the sample without growth, flame or Physarum. Both configurations matched JavaScript exactly.</p>"""
html += table(small, wide, "Width 1", "Width 16")
html += f"""<h2>Which operations ran together?</h2>
<p>{len(owners)} of {len(mixed["names"])} programs shared work with another program before counting compositing and final RGB conversion. Each row counts only calls with at least two distinct programs. Multiple nodes from one program can occupy different lanes. Dispatch order may vary as CPU workers finish.</p>
<section><table><tr><th>Operation</th><th>Largest batch</th><th>Lanes</th><th>Shared calls</th><th>Programs</th></tr>"""
for op, calls in sorted(groups.items(), key=lambda kv: -max(map(len, kv[1]))):
    width = max(map(len, calls))
    html += f'<tr><td>{escape(op)}</td><td><div class="bar"><i style="width:{100 * width / 16}%"></i></div></td><td>{width}</td><td>{len(calls)}</td><td>{len(set(i for ids in calls for i in ids))}</td></tr>'
html += """</table></section>
<p>Fluid, reaction and deposition group simulation updates after individual setup. Filament and stipple paint rows cover color mapping after individual placement and rasterization. Shape-specific transforms, sparse rasterization and hybrid combinations still use individual tasks.</p>
<h2>CUDA pixel checks</h2>"""
for cohort in (mixed, current["simple"]):
    html += f"<p>{len(cohort['names']) - len(cohort['mismatches'])} of {len(cohort['names'])} programs matched the reference byte for byte.</p>"
    for name, (count, maximum) in cohort["mismatches"].items():
        html += f'<p><a href="/graph-training/{name}.json">{name}</a> differs at {count} pixels by at most {maximum} RGB levels. See the <a href="/renderer-profile/">baseline comparison</a> for the amplified difference.</p>'
html += f"""<p>The original eight simple controls took {median(previous["fast_batch"]):.2f} ms per batch before and {median(current["simple"]):.2f} ms with the DAG. Each trial averages 50 calls.</p></html>"""
(out / "index.html").write_text(html)
