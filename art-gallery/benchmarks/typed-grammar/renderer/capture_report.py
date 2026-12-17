"""Summarize CUDA Graph experiments on Endymion's saved workload."""

import json
import sys
from collections import Counter
from pathlib import Path
from statistics import median

src = Path(sys.argv[1])
out = Path(__file__).resolve().parents[3] / "dist/renderer-capture"
out.mkdir(exist_ok=True)
data = {
    k: json.loads((src / f"{k}.json").read_text())
    for k in ("capture", "fresh", "small", "gabor")
}
initial = data["capture"]
rows = ""
for k, label in [
    ("fresh", "Noise + Gabor"),
    ("small", "Small noise + Gabor"),
    ("gabor", "Gabor only"),
]:
    sample = data[k]
    trials = sample["trials"]
    assert len(trials) == 10 and sample["groups"] == data["fresh"]["groups"]
    saved = [t["eager_ms"] - t["replay_ms"] for t in trials]
    fraction = [1 - t["replay_ms"] / t["eager_ms"] for t in trials]
    setup = sum(ms for key, ms in sample["setup"])
    mib = 2**20
    counts = sum((Counter(t["counts"]) for t in trials), Counter())
    hits = sum(v for op, v in counts.items() if op.endswith(" hit"))
    rows += f"""<tr><td>{label}</td><td>{len(sample["setup"])}</td><td>{hits}/{sum(counts.values())}</td>
<td>{setup:.0f}</td><td>{sample["extra_reserved"] / mib:.0f}</td><td>{sample["free_drop"] / mib:.0f}</td>
<td>{median(saved):.1f}</td><td>{median(fraction):.1%}</td><td>{sum(x > 0 for x in saved)}/10</td></tr>"""
table = ""
for t in data["fresh"]["trials"]:
    a, b = t["eager_ms"], t["replay_ms"]
    table += f"""<tr><td>{t["group"]}</td><td>{t["changed"]}</td><td>{a:.1f}</td><td>{b:.1f}</td>
<td>{a - b:.1f}</td><td><meter min="0" max="100" value="{max(0, a - b)}"></meter></td></tr>"""
frozen = sum(
    (Counter(t["counts"]) for t in initial["trials"] if t["phase"] == "frozen"),
    Counter(),
)
steady = [t for t in initial["trials"] if t["phase"] == "steady"]
base = {t["group"]: t["ms"] for t in steady if not t["mode"]}
fluid = median(base[t["group"]] - t["ms"] for t in steady if t["mode"] == "fluid")
changed = sum(t["changed"] for t in data["fresh"]["trials"])
(out / "results.json").write_text(json.dumps(data, indent=1))
(out / "index.html").write_text(f"""<!doctype html><meta charset=utf-8>
<meta name=viewport content="width=device-width, initial-scale=1"><title>CUDA Graph replay</title>
<style>
body{{max-width:980px;margin:5vw auto;padding:0 20px;background:#faf9f5;color:#172e31;font:17px/1.55 system-ui}}
h1,h2{{line-height:1.1;letter-spacing:-.035em;margin:1.4em 0 .5em}}h1{{font-size:clamp(30px,5vw,50px)}}
a,small{{color:#006963}}a{{margin-right:18px}}div{{overflow:auto}}
table{{width:100%;font-size:15px;font-variant-numeric:tabular-nums;border-collapse:collapse}}
th,td{{text-align:right;padding:9px 5px;border-bottom:1px solid #cad4cf;white-space:nowrap}}td:first-child,th:first-child{{text-align:left}}
</style><nav><a href="/">Gallery</a><a href="/renderer-pools/">Worker profile</a><a href="results.json">Measurements</a></nav>
<h1>CUDA Graph replay</h1>
<small>ENDYMION · RTX 3090 · 32 IMAGES PER BATCH · 4 CPU THREAD WORKERS</small>
<p>Each captured graph runs one recurring operation with fresh tensor inputs. Timing includes copying inputs, replaying GPU work, cloning outputs and synchronizing the complete render. Training, decoding and reward scoring are excluded.</p>
<h2>Cache size and speed</h2>
<div><table><tr><th>Captured work</th><th>Graphs</th><th>Hits</th><th>Setup ms</th><th>Reserved MiB</th><th>Device MiB</th><th>Saved ms</th><th>Saved %</th><th>Wins</th></tr>{rows}</table></div>
<p>Each row used one initial capture batch followed by ten paired trials. Savings are medians of paired differences and percentages. Small noise limits each input to 192² elements across lanes. Hits count eligible operation calls, including misses for oversized inputs. Gabor alone has fewer opportunities.</p>
<p>Setup sums synchronized per-graph warmup, capture and first replay. Reserved memory is the increase in PyTorch allocator reservations. Device memory is the observed drop in free GPU memory, including allocator reservations. These measurements overlap.</p>
<h2>Noise and Gabor with changed inputs</h2>
<div><table><tr><th>Batch</th><th>Changed images</th><th>Eager ms</th><th>Replay ms</th><th>Saved ms</th><th>0 – 100 ms</th></tr>{table}</table></div>
<p>Odd batches shuffled the original 32 programs. Even batches sampled 32 of 40 programs. We changed seeds, noise frequencies, Gabor orientations and fluid iteration counts. {changed} of 320 output images differed from their original references. All 320 matched eager PyTorch byte for byte in each configuration. The modified inputs share existing graph structures and have no independent JavaScript reference here.</p>
<h2>Fluid reuse</h2>
<p>In the separate original-plan experiment, a frozen fluid cache served {frozen["fluid hit"]} of {frozen["fluid hit"] + frozen["fluid miss"]} calls across five remixed batches. Lane counts and iteration counts specialize the graph. After expanding the cache, median fluid-only savings were {fluid:+.1f} ms per batch over six comparisons. All original-plan renders matched saved JavaScript pixels.</p>""")
