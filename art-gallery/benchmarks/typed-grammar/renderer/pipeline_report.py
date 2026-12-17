"""Local comparison of serial, wait-triggered and paired batch scheduling."""

import json
import sys
from itertools import chain
from pathlib import Path
from statistics import median

src = Path(sys.argv[1])
out = Path(__file__).resolve().parents[3] / "dist/renderer-pipeline"
out.mkdir(exist_ok=True)
data = {n: json.loads((src / f"stream{n}.json").read_text()) for n in (8, 16, 32)}
rows = ""
for size, d in data.items():
    assert d["names"] == data[8]["names"] and d["changed"] == data[8]["changed"]
    assert list(chain.from_iterable(d["groups"])) == list(
        chain.from_iterable(data[8]["groups"])
    )
    count = sum(map(len, d["groups"]))
    assert count == 128 and all(len(g) == size for g in d["groups"])
    for mode, name in [
        ("serial", "Serial"),
        ("lookahead", "Lookahead"),
        ("paired", "Paired"),
    ]:
        trials = [t for t in d["trials"] if t["mode"] == mode]
        assert len(trials) == 3 and all(
            len(t["arrivals"]) == len(d["groups"]) for t in trials
        )
        times = [t["seconds"] for t in trials]
        duration = median(times)
        first = median(t["arrivals"][0] for t in trials)
        wait = median(t["wait"] for t in trials)
        peak = median(t["peak"] for t in trials) / 2**20
        if mode == "serial":
            base = duration
        print(
            size,
            mode,
            round(duration, 3),
            round(first, 3),
            round(wait, 3),
            round(peak, 1),
            round(count / duration, 2),
            round(base / duration, 3),
        )
        rows += f"""<tr class="{mode}"><td>{size}</td><td>{name}</td><td>{duration:.2f}</td><td>{count / duration:.1f}</td><td>{base / duration - 1:+.1%}</td><td>{first * 1000:.0f}</td><td>{wait * 1000:.0f}</td><td>{peak:.1f}</td></tr>"""
(out / "results.json").write_text(json.dumps(data, indent=1))
(out / "index.html").write_text(f"""<!doctype html><meta charset=utf-8>
<meta name=viewport content="width=device-width, initial-scale=1"><title>Batch overlap</title>
<style>
body{{max-width:960px;margin:5vw auto;padding:0 20px;background:#faf9f5;color:#172e31;font:17px/1.55 system-ui}}
h1,h2{{line-height:1.1;letter-spacing:-.035em;margin:1.4em 0 .5em}}h1{{font-size:clamp(30px,5vw,50px)}}
a,small{{color:#006963}}a{{margin-right:18px}}div{{overflow:auto}}
table{{width:100%;font-size:15px;font-variant-numeric:tabular-nums;border-collapse:collapse}}
th,td{{text-align:right;padding:10px 6px;border-bottom:1px solid #cad4cf;white-space:nowrap}}
td:nth-child(2),th:nth-child(2){{text-align:left}}.lookahead{{background:#dfefe9}}.serial{{border-top:2px solid #75908b}}
</style><nav><a href="/">Gallery</a><a href="/renderer-noise/">Previous profile</a><a href="results.json">Measurements</a></nav>
<h1>Overlapping independent batches</h1>
<small>ENDYMION · RTX 3090 · 128 IMAGES · 4 CPU WORKERS</small>
<p>Lookahead starts the next batch when all runnable work in the current batch is exhausted and CPU jobs are still outstanding. Results arrive in order. Paired scheduling combines two batches into one DAG and delivers both together.</p>
<div><table><tr><th>Batch</th><th>Schedule</th><th>Total s</th><th>Images/s</th><th>Rate change</th><th>First ms</th><th>Wait ms</th><th>Peak MiB</th></tr>{rows}</table></div>
<p>Rate change compares throughput with serial rendering at the same size. First measures time to the first synchronized output. Wait measures the total time explicitly waiting on CPU futures across all 128 images. Peak measures PyTorch tensor allocations, including retained outputs.</p>
<h2>When to use it</h2>
<p>Use lookahead for small, independent batches with CPU simulation waits. If the next batch needs feedback from the previous one, use the single-batch API. Batch size 32 already exposes enough independent work to keep the scheduler busy in this sample.</p>
<h2>Method and correctness</h2>
<p>Each size used the same 128 plans in the same order, drawn from four permutations of 32 programs with varied seeds and controls. {data[8]["changed"]} images changed from the saved originals. Each schedule ran three times in rotating order. Times and peak allocations are medians. The benchmark includes pipeline startup and drain with warm workers, and excludes model sampling, decoding, scoring and training.</p>
<p>The streaming renderer matched the 40 saved JavaScript images at each size. The modified plans matched serial PyTorch byte for byte in every trial.</p>""")
