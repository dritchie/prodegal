"""Build the local Endymion report for field sampling or procedural noise."""

import json
import sys
from pathlib import Path
from statistics import median

src = Path(sys.argv[1])
noise = "--noise" in sys.argv
out = (
    Path(__file__).resolve().parents[3]
    / "dist"
    / ("renderer-noise" if noise else "renderer-fields")
)
out.mkdir(exist_ok=True)
data = {
    k: json.loads((src / f"{k}.json").read_text())
    for k in ("paired", "marks", "trace", "summary", "prior", "final")
}
tests = data["final"]["results"]
assert all(not row["mismatches"] for row in tests.values())
assert tests["mixed"]["names"] == data["trace"]["names"] == data["marks"]["names"]
assert not data["trace"]["diff"] and not data["marks"]["diff"]
assert len(tests["mixed"]["names"]) == 32 and len(tests["simple"]["names"]) == 8
pairs = data["paired"]
base = median(pairs["previous"])
current = median(pairs["both"])
rows = ""
labels = [
    ("previous", "Previous renderer"),
    ("contours", "Native contours"),
    ("bundle", "Bundle and gradients"),
    ("advect", "Advection"),
    ("both", "All three"),
]
title = "Contours and field sampling"
previous = "trees"
details = "Native contour extraction preserves open path and loop order. CUDA kernels sample artwork bundles, compute field gradients and integrate advection trajectories."
checks = "Intermediate tests compared ordered paths on 85 grids, six bundles and gradient pairs, and 18 advection cases."
varied = ""
if noise:
    title = "Fused procedural noise"
    previous = "fields"
    labels = [
        ("previous", "Previous renderer"),
        ("noise", "Value and Perlin noise"),
        ("gabor", "Gabor"),
        ("both", "Both kernels enabled"),
    ]
    details = "CUDA fuses seeded noise evaluation across octaves and Gabor sampling across nine neighboring cells. CUDA Graph replay was disabled."
    checks = "Intermediate checks covered 40 raw fields, 24 five-lane batches and 20 Gabor cases before and after normalization."
    trials = data["varied"] = json.loads((src / "varied.json").read_text())
    assert len(trials) == 10
    delta = [t["eager_ms"] - t["fused_ms"] for t in trials]
    fraction = median(1 - t["fused_ms"] / t["eager_ms"] for t in trials)
    eager, fast = [
        median(t[k] for t in trials) / 2**20 for k in ("eager_bytes", "fused_bytes")
    ]
    varied = f"""<h2>Changing inputs</h2>
<p>Fusion won {sum(x > 0 for x in delta)} of 10 paired batches, saving a median {median(delta):.1f} ms ({fraction:.1%}).
Median peak PyTorch tensor allocation went from {eager:.1f} to {fast:.1f} MiB. This excludes allocator reservations.</p>
<p>We varied program order, batch composition, seeds, noise frequency, Gabor orientation and fluid iterations using the <a href="/renderer-capture/">replay experiment</a> inputs.
All 320 images matched eager PyTorch byte for byte. These variants reuse existing graph structures and have no independent JavaScript reference here.</p>"""
for k, name in labels:
    v = pairs[k]
    assert len(v) == len(labels)
    m = median(v)
    rows += f"<tr><td>{name}</td><td>{m:.3f}</td><td>{min(v):.3f} – {max(v):.3f}</td><td>{32 / m:.2f}</td></tr>"
cases = {}
for t in data["marks"]["trials"]:
    cases.setdefault(t["skip"], []).append(t["seconds"])
assert len(cases) == 6
replay = ""
for k, v in cases.items():
    if not k:
        continue
    assert len(v) == 3
    delta = [x - y for x, y in zip(cases[""], v, strict=True)]
    replay += f"<tr><td>{k.replace(' ', ' + ')}</td><td>{median(delta) * 1000:.0f}</td><td>{min(delta) * 1000:.0f} to {max(delta) * 1000:.0f}</td></tr>"


def launches(key):
    return sum(v[0] for v in data[key]["ops"].values())


(out / "results.json").write_text(json.dumps(data, indent=1))
(out / "index.html").write_text(f"""<!doctype html><meta charset=utf-8>
<meta name=viewport content="width=device-width, initial-scale=1"><title>{title}</title>
<style>
body{{max-width:810px;margin:5vw auto;padding:0 20px;background:#faf9f5;color:#172e31;font:17px/1.55 system-ui}}
h1,h2{{line-height:1.1;letter-spacing:-.035em;margin:1.4em 0 .5em}}h1{{font-size:clamp(30px,5vw,50px)}}
a,small{{color:#006963}}a{{margin-right:18px}}
table{{width:100%;font-size:15px;font-variant-numeric:tabular-nums;border-collapse:collapse}}
th,td{{text-align:right;padding:9px 4px;border-bottom:1px solid #cad4cf}}td:first-child,th:first-child{{text-align:left}}
</style><nav><a href="/">Gallery</a><a href="/renderer-{previous}/">Previous profile</a><a href="results.json">Measurements</a></nav>
<h1>{title}</h1>
<small>ENDYMION · RTX 3090 · 32 MIXED PROGRAMS · 4 WORKERS</small>
<p><strong>{base / current:.2f}× throughput</strong> with all changes enabled. Median batch time fell {1 - current / base:.1%}.</p>
<table><tr><th>Enabled changes</th><th>Median s</th><th>Range s</th><th>Images/s</th></tr>{rows}</table>
<p>{len(labels)} warm runs per configuration in rotating order, with the same prepared plans, worker pool and 16-lane executor.
Timing ends at CUDA synchronization and excludes decoding and reward scoring.</p>
<p>{details}
Nsight Systems recorded {launches("prior"):,} kernel launches in the previous profile and {launches("summary"):,} in this one.</p>
{varied}<h2>Remaining costs</h2>
<table><tr><th>Replayed work</th><th>Median saved, ms</th><th>Range, ms</th></tr>{replay}</table>
<p>Replaying the same intermediate outputs measures the potential benefit of skipping work. Savings are paired differences across three rounds. They overlap and include scheduling effects. Ranges crossing zero are inconclusive.</p>
<h2>Pixel checks</h2>
<p>All {len(labels) ** 2} timed renders matched the saved JavaScript reference. Eight additional controls matched too.
{checks}</p>""")
