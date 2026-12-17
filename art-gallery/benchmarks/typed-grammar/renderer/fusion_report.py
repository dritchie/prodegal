"""Build the Endymion renderer fusion report from benchmark and trace JSON."""

import json
import sys
from pathlib import Path
from statistics import median

src = Path(sys.argv[1])
out = Path(__file__).resolve().parents[3] / "dist/renderer-fusion"
out.mkdir(exist_ok=True)
data = {
    k: json.loads((src / f"{k}.json").read_text())
    for k in ("paired", "post", "fused_summary", "summary_post", "trace")
}
p = data["paired"]
assert p["names"][:32] == data["post"]["names"] == data["trace"]["names"]
assert not (
    p["mixed_fused"]
    or p["simple_fused"]
    or data["post"]["diff"]
    or data["trace"]["diff"]
)
assert p["mixed_eager"] == {"85-0193": [8, 2]} and len(p["names"]) == 40
times = {
    k: [t["seconds"] for t in p["runs"] if t["part"] == "mixed" and t["mode"] == k]
    for k in ("eager", "fused")
}
assert all(len(v) == 3 for v in times.values())
a, b = map(median, times.values())
traces = [data[k]["ops"] for k in ("summary_post", "fused_summary")]
totals = [sum(v[0] for v in trace.values()) for trace in traces]
rows = ""
for k in ["filaments", "fluid", "deposition", "reaction", "stage:deform"]:
    old, new = [trace[k][0] for trace in traces]
    rows += f"<tr><td>{k}</td><td>{old:,}</td><td>{new:,}</td><td>{new / old - 1:+.1%}</td></tr>"
workers = ""
trials = data["post"]["trials"]
for k in dict.fromkeys(t["skip"] for t in trials):
    v = [t["seconds"] for t in trials if t["skip"] == k]
    assert len(v) == 3
    if not k:
        base = v
    delta = median(x - y for x, y in zip(base, v, strict=True))
    workers += f"<tr><td>{k.replace(' ', ' + ') or 'Full render'}</td><td>{median(v):.3f}</td><td>{delta:+.3f}</td></tr>"
bars = ""
for k, v in times.items():
    bars += f'<p>{k.title()} · {median(v):.3f} s <small>({min(v):.3f} – {max(v):.3f})</small></p><div style="width:{median(v) / a * 100:.1f}%"></div>'
(out / "results.json").write_text(json.dumps(data, indent=1))
(out / "index.html").write_text(f"""<!doctype html><meta charset=utf-8>
<meta name=viewport content="width=device-width, initial-scale=1"><title>CUDA fusion</title>
<style>
body{{max-width:820px;margin:5vw auto;padding:0 20px;background:#faf9f5;color:#172e31;font:17px/1.55 system-ui}}
h1,h2{{line-height:1.1;letter-spacing:-.035em;margin:1.4em 0 .5em}}h1{{font-size:clamp(30px,5vw,50px)}}
a,small{{color:#006963}}a{{margin-right:18px}}div{{height:14px;background:#006963}}div:first-of-type{{background:#a9bbb8}}
table{{width:100%;font-size:15px;font-variant-numeric:tabular-nums;border-collapse:collapse}}
th,td{{text-align:right;padding:8px 3px;border-bottom:1px solid #cad4cf}}td:first-child,th:first-child{{text-align:left}}
</style><nav><a href="/">Gallery</a><a href="/renderer-bottlenecks/">Earlier profile</a><a href="results.json">Measurements</a></nav>
<h1>CUDA fusion · {a / b:.2f}× throughput</h1>
<small>ENDYMION · RTX 3090 · 32 MIXED PROGRAMS · 4 WORKERS</small>
<p>Fusing filament paths and mark accumulation, fluid, reaction and deposition raised throughput from {32 / a:.2f} to {32 / b:.2f} images/s.
Median batch time fell {1 - b / a:.1%}.</p>
{bars}
<p>Three interleaved warm runs per mode, synchronized at batch boundaries. The bars show medians, with ranges in parentheses.
Both modes used native growth and the same 16-lane DAG executor. Timing excludes decoding, model inference and reward scoring.
An earlier run with a competing GPU job was excluded.</p>
<h2>What should we optimize next?</h2>
<p>Move Physarum and flame to native CPU code. Both compete for the four worker slots. When both finish immediately, the median batch takes less than two seconds. Deformation leads GPU launch count.</p>
<table><tr><th>Replayed work</th><th>Median s</th><th>Paired saving s</th></tr>{workers}</table>
<p>The separate replay experiment reuses exact intermediate outputs for this fixed batch. Savings include scheduling and transport effects. Each row uses the median of three differences against its round’s baseline. Savings overlap. The small negative solver result is within run variation.</p>
<h2>Kernel launches · {totals[0]:,} → {totals[1]:,}</h2>
<table><tr><th>Dispatch</th><th>Earlier</th><th>Fused</th><th>Change</th></tr>{rows}</table>
<p>Nsight Systems traces from the previous and current profiles. Attribution uses the active dispatch at launch time and may include adjacent worker finalization. Dispatch order and batching can change as workers finish.</p>
<h2>Pixel comparison</h2>
<p>All 32 mixed programs and eight controls matched the saved JavaScript pixels. The eager renderer differed at eight pixels in 85-0193.
Enabling just the new path integrator resolved that case. These results cover the measured plans only.</p>""")
