"""Build the local Endymion executor comparison."""

import json
import sys
from pathlib import Path
from statistics import median

src = Path(sys.argv[1])
out = Path(__file__).resolve().parents[3] / "dist/renderer-pools"
out.mkdir(exist_ok=True)
data = {
    key: json.loads((src / f"{key}.json").read_text())
    for key in ("pool", "sweep", "main")
}
control = data["main"]["results"]
assert data["pool"]["names"] == data["sweep"]["names"] == control["mixed"]["names"]
assert len(control["mixed"]["names"]) == 32 and len(control["simple"]["names"]) == 8
assert not any(v["mismatches"] for v in control.values())


def table(key, count):
    rows = ""
    for name, values in data[key]["warm"].items():
        assert len(values) == count
        backend, num = name.split("-")
        label = "threads" if backend == "thread" else "processes"
        rows += f"""<tr><td>{num} {label}</td><td>{data[key]["first"][name]:.3f}</td><td>{median(values):.3f}</td><td>{min(values):.3f} – {max(values):.3f}</td><td>{32 / median(values):.2f}</td></tr>"""
    return f"""<table><tr><th>Workers</th><th>First s</th><th>Warm s</th><th>Warm range s</th><th>Images/s</th></tr>{rows}</table>"""


warm = data["pool"]["warm"]
paired = [p - t for p, t in zip(warm["process-4"], warm["thread-4"], strict=True)]
(out / "results.json").write_text(json.dumps(data, indent=1))
(out / "index.html").write_text(f"""<!doctype html><meta charset=utf-8>
<meta name=viewport content="width=device-width, initial-scale=1"><title>Renderer worker pools</title>
<style>
body{{max-width:810px;margin:5vw auto;padding:0 20px;background:#faf9f5;color:#172e31;font:17px/1.55 system-ui}}
h1,h2{{line-height:1.1;letter-spacing:-.035em;margin:1.4em 0 .5em}}h1{{font-size:clamp(30px,5vw,50px)}}
a,small{{color:#006963}}a{{margin-right:18px}}
table{{width:100%;font-size:15px;font-variant-numeric:tabular-nums;border-collapse:collapse}}
th,td{{text-align:right;padding:9px 4px;border-bottom:1px solid #cad4cf}}td:first-child,th:first-child{{text-align:left}}
</style><nav><a href="/">Gallery</a><a href="/renderer-fields/">Previous profile</a><a href="results.json">Measurements</a></nav>
<h1>Threads shorten the first batch</h1>
<small>ENDYMION · RTX 3090 · 32 MIXED PROGRAMS · 16 LANES</small>
<p>With native growth, flame and Physarum, automatic selection now uses threads when workers are requested.
This saves roughly 0.6 seconds on the first batch. Keep the pool open for training.</p>
<h2>Four workers · ten rounds</h2>
{table("pool", 10)}
<p>Warm times overlapped. The median paired saving was {median(paired) * 1000:.1f} ms. Threads won {sum(x > 0 for x in paired)} of ten rounds.
The initial sweep showed a larger gain that did not repeat.</p>
<h2>Initial sweep · five rounds</h2>
{table("sweep", 5)}
<p>The first column of timings includes pool construction and one synchronized render after warming CUDA and imports. Warm columns show median and range with the same pools reused in rotating order. The repeat reversed the initial startup order. Growth could use four internal threads per job. Both runs exclude decoding, training and reward scoring.</p>
<h2>Correctness</h2>
<p>Every timed output matched the saved JavaScript pixels. Automatic selection also passed all 32 mixed programs and eight control images.</p>""")
