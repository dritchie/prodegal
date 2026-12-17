"""Build the Endymion particle profile from paired, replay and Nsight results."""

import json
import sys
from pathlib import Path
from statistics import median

src = Path(sys.argv[1])
out = Path(__file__).resolve().parents[3] / "dist/renderer-particles"
out.mkdir(exist_ok=True)
data = {
    key: json.loads((src / f"{key}.json").read_text())
    for key in ("particles", "shared", "trace", "solo_summary", "replay", "native")
}
p = data["particles"]
assert p["names"] == data["trace"]["names"] == data["shared"]["names"]
assert len(p["names"]) == 32 and not data["trace"]["diff"]
assert all(not x["mismatches"] for x in data["native"]["results"].values())
assert p["verified"].count("flame") == 13 and p["verified"].count("physarum") == 8
assert len(p["python"]) == len(p["native"]) == 4
a, b = median(p["python"]), median(p["native"])
ops = data["solo_summary"]["ops"]
kernels = sum(v[0] for v in ops.values())
bars = ""
for k, name in [("python", "Python"), ("native", "Native C++")]:
    v = p[k]
    bars += f'<p>{name} · {median(v):.3f} s <small>({min(v):.3f} – {max(v):.3f})</small></p><div style="width:{median(v) / a * 100:.1f}%"></div>'
rows = ""
base = data["replay"][""]
for k, v in data["replay"].items():
    assert len(v) == 3
    saved = median(x - y for x, y in zip(base, v, strict=True))
    name = k.replace("stage:deform", "deformation").replace(" ", " + ") or "Full render"
    rows += f"<tr><td>{name}</td><td>{median(v):.3f}</td><td>{saved:+.3f}</td></tr>"
(out / "results.json").write_text(json.dumps(data, indent=1))
(out / "index.html").write_text(f"""<!doctype html><meta charset=utf-8>
<meta name=viewport content="width=device-width, initial-scale=1"><title>Native particle simulations</title>
<style>
body{{max-width:820px;margin:5vw auto;padding:0 20px;background:#faf9f5;color:#172e31;font:17px/1.55 system-ui}}
h1,h2{{line-height:1.1;letter-spacing:-.035em;margin:1.4em 0 .5em}}h1{{font-size:clamp(30px,5vw,50px)}}
a,small{{color:#006963}}a{{margin-right:18px}}div{{height:14px;background:#006963}}div:first-of-type{{background:#a9bbb8}}
table{{width:100%;font-size:15px;font-variant-numeric:tabular-nums;border-collapse:collapse}}
th,td{{text-align:right;padding:8px 3px;border-bottom:1px solid #cad4cf}}td:first-child,th:first-child{{text-align:left}}
</style><nav><a href="/">Gallery</a><a href="/renderer-fusion/">CUDA fusion</a><a href="results.json">Measurements</a></nav>
<h1>Native particles · {a / b:.2f}× throughput</h1>
<small>ENDYMION · RTX 3090 · 32 MIXED PROGRAMS · 4 WORKERS</small>
<p>Moving Physarum and flame into C++ raised throughput from {32 / a:.2f} to {32 / b:.2f} images/s.
Median batch time fell {1 - b / a:.1%}. Both modes used fused CUDA, native growth and a 16-lane DAG executor.</p>
{bars}
<p>Four interleaved warm renders per mode, timed from prepared plans to synchronized output.
Ranges appear in parentheses. Decoding and reward scoring are excluded.
An earlier run with a competing GPU process is recorded separately in the raw data under “shared”.</p>
<h2>What still holds up the batch?</h2>
<table><tr><th>Replayed stage</th><th>Median s</th><th>Paired saving s</th></tr>{rows}</table>
<p>Three separate rounds replayed exact intermediate results and geometry for the same plans.
Savings are median differences within each round. They include scheduling effects and cannot be added.
Each render matched the reference pixels.</p>
<p>Nsight Systems attributed {ops["stage:deform"][0]:,} of {kernels:,} kernel launches to deformation.
Fracture used {ops["fracture"][0]:,} launches with {ops["fracture"][1]:.1f} ms of kernel time.
Dispatch attribution can include worker finalization. Replay covers each complete stage, including its CPU work.</p>
<h2>Pixel comparison</h2>
<p>All 13 flame and eight Physarum grids matched Python byte for byte before normalization.
The 32 mixed programs and eight controls matched the saved JavaScript pixels. These checks cover the tested programs only.</p>""")
