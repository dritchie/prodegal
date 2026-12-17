"""Build the local Endymion native-growth report from matched measurements."""

import json
import sys
from pathlib import Path
from statistics import median

import torch
from PIL import Image

from corpus import dist
from oracle import Oracle

source = Path(sys.argv[1])
out = dist / "renderer-growth"
out.mkdir(exist_ok=True)
inputs = {
    name: json.loads((source / f"{name}.json").read_text())
    for name in ("timings", "python", "threads2", "latest", "threads8")
}
jobs = inputs["timings"]
runs = [
    (label, inputs[key]["results"]["mixed"])
    for label, key in [
        ("Python", "python"),
        ("2 threads", "threads2"),
        ("4 threads · default", "latest"),
        ("8 threads", "threads8"),
    ]
]
base = runs[0][1]
assert all(row["names"] == base["names"] and row["mismatches"] == base["mismatches"] for _, row in runs)
verified = None
if (source / "corpus.jsonl").exists() and (source / "growth.jsonl").exists():

    def load_results(name):
        return {row["name"]: row for row in map(json.loads, (source / name).read_text().splitlines())}

    full = load_results("corpus.jsonl")
    growth = load_results("growth.jsonl")
    assert growth.keys() <= full.keys()
    assert all(full[k] == v for k, v in growth.items())
    assert all(row["maximum"] == 0 for row in full.values())
    inputs["cpu"] = dict(corpus=full, rerun=list(growth))
    verified = f"<p>All {len(full)} saved programs matched JavaScript on CPU. All {len(growth)} programs with growth matched again with the final build and a different batch size.</p>"
(out / "measurements.json").write_text(json.dumps(inputs, indent=1) + "\n")
html = """<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Native growth · Endymion</title><style>
body{background:#111717;color:#ecf0ee;margin:auto;padding:36px 5vw 90px;max-width:980px;font:16px/1.55 system-ui}
nav{display:flex;gap:24px;flex-wrap:wrap}a{color:#94dbc5;text-underline-offset:4px}p{color:#c1ceca;max-width:76ch}
h1{font-size:clamp(34px,6vw,56px);letter-spacing:-.04em;line-height:1.1;margin-bottom:14px}h2{margin:36px 0 6px}
section{overflow-x:auto}table{width:100%;border-collapse:collapse;font-variant-numeric:tabular-nums}
td,th{text-align:right;padding:8px;white-space:nowrap;border-bottom:1px solid #354241}
td:first-child,th:first-child{text-align:left}th{color:#a2b2ad;font-weight:500}
figure{margin:24px 0}img{max-width:100%;height:auto}figcaption{font-size:14px}
.bar{height:10px;background:#23302e;min-width:100px}.bar i{display:block;background:#94dbc5;height:100%}
</style><nav><a href="/">Gallery</a><a href="/renderer-audit/">CPU parity</a><a href="/renderer-dag/">Earlier DAG measurements</a><a href="measurements.json">Raw measurements</a></nav>
<h1>Native curve growth</h1>
<p>Endymion · Core i9-11900F · RTX 3090 · 192 × 192 RGB</p>
<h2>32 programs per CUDA request</h2>
<p>One set of prepared plans, four CPU workers and up to 16 lanes per PyTorch call. Only the growth implementation and its thread limit change. Times are medians of three warm, synchronized trials. Decoder time, worker startup and reward evaluation are excluded.</p>
<section><table><tr><th>Growth</th><th>Duration</th><th>Seconds</th><th>Images/s</th><th>Speedup</th></tr>"""
for label, row in runs:
    t = median(row["times_ms"])
    gain = median(base["times_ms"]) / t
    html += f'<tr><td>{label}</td><td><div class="bar"><i style="width:{100 / gain}%"></i></div></td><td>{t / 1000:.2f}</td><td>{row["images_per_second"]:.2f}</td><td>{gain:.2f}×</td></tr>'
html += """</table></section>
<p>Thread limits apply per growth job. Small curves with fewer than 1,024 points stay single-threaded. The default gives other jobs room to run. Endymion uses AVX2 by default.</p>
<h2>Growth alone</h2>
<p>Each row represents a separate growth operation. The two calls in 100-0198 have different inputs. Times include initial path preparation and returning the segments to Python. They exclude guide generation, rasterization and other graph work. Python was timed once per operation. Native results are medians of three trials.</p>
<section><table><tr><th>Program</th><th>Segments</th><th>Python ms</th><th>Scalar 1T ms</th><th>AVX2 4T ms</th><th>Speedup</th></tr>"""


def timing(row, t, w):
    return median(next(x["times_ms"] for x in row["trials"] if x["threads"] == t and x["lanes"] == w))


for row in jobs:
    t = timing(row, 4, 4)
    html += f"<tr><td>{row['name']} · {row['index'] + 1}</td><td>{row['segments']:,}</td><td>{row['python_ms']:,.1f}</td><td>{timing(row, 1, 1):.2f}</td><td>{t:.2f}</td><td>{row['python_ms'] / t:.1f}×</td></tr>"
html += """</table></section><h2>Large contour workloads</h2>
<p>Milliseconds per growth operation. Every tested configuration returned identical ordered segment coordinates, widths, ages and regions to Python.</p>
<section><table><tr><th>Program</th><th>Threads</th><th>Scalar</th><th>AVX2</th><th>AVX-512</th></tr>"""
for row in jobs:
    if row["seeded"]:
        for t in (1, 2, 4, 8):
            html += (
                f"<tr><td>{row['name']}</td><td>{t}</td>"
                + "".join(f"<td>{timing(row, t, w):.2f}</td>" for w in (1, 4, 8))
                + "</tr>"
            )
html += """</table></section><h2>Pixel checks</h2>"""
html += f"<p>CUDA matched JavaScript on {len(base['names']) - len(base['mismatches'])} of {len(base['names'])} programs in each run.</p>"
if verified:
    html += verified
for name, (count, error) in base["mismatches"].items():
    html += f"<p>{name} differed at {count} pixels by at most {error} RGB levels with both Python and native growth.</p>"
html += """<p>The strips below show JavaScript, native growth with CPU PyTorch, and the absolute difference amplified 32×.</p>"""
torch.set_num_threads(1)
with Oracle() as oracle:
    for name in dict.fromkeys(r["name"] for r in jobs):
        g = json.loads((dist / "graph-training" / f"{name}.json").read_text())
        ref = oracle.reference(g)
        got = oracle.render([g])[0][0].permute(1, 2, 0)
        diff = (ref.int() - got.int()).abs()
        assert diff.max() == 0, name
        strip = torch.cat([ref, got, (diff * 32).clamp(0, 255).byte()], 1)
        Image.fromarray(strip.numpy()).save(out / f"{name}.png")
        html += f'<figure><img width="576" height="192" src="{name}.png" alt="Matched renders of {name}"><figcaption><a href="/graph-training/{name}.json">{name}</a> · zero changed pixels</figcaption></figure>'
(out / "index.html").write_text(html + "</html>")
