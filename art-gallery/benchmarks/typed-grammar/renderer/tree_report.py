"""Build the local Endymion geometry and transform report."""

import json
import sys
from pathlib import Path
from statistics import median

src = Path(sys.argv[1])
out = Path(__file__).resolve().parents[3] / "dist/renderer-trees"
out.mkdir(exist_ok=True)
data = {
    k: json.loads((src / f"{k}.json").read_text())
    for k in ("paired", "remaining", "trace", "summary", "prior", "final")
}
tests = data["final"]["results"]
assert all(not row["mismatches"] for row in tests.values())
assert tests["mixed"]["names"] == data["trace"]["names"] and not data["trace"]["diff"]
assert len(tests["mixed"]["names"]) == 32 and len(tests["simple"]["names"]) == 8
pairs = data["paired"]
base = median(pairs["previous"])
both = median(pairs["both"])
rows = ""
for k, name in [
    ("previous", "Previous renderer"),
    ("trees", "C++ branches and tiles"),
    ("transforms", "CUDA transforms"),
    ("both", "Both changes"),
]:
    v = pairs[k]
    assert len(v) == 4
    m = median(v)
    rows += f"<tr><td>{name}</td><td>{m:.3f}</td><td>{min(v):.3f} – {max(v):.3f}</td><td>{32 / m:.2f}</td></tr>"
replay = ""
for k, v in data["remaining"].items():
    if not k:
        continue
    assert len(v) == 3
    delta = [x - y for x, y in zip(data["remaining"][""], v, strict=True)]
    name = "All seven stages" if " " in k else k
    replay += f"<tr><td>{name}</td><td>{median(delta) * 1000:.0f}</td><td>{min(delta) * 1000:.0f} to {max(delta) * 1000:.0f}</td></tr>"


def launches(key):
    return sum(data[key]["ops"][k][0] for k in ("transform", "velocity:transform"))


(out / "results.json").write_text(json.dumps(data, indent=1))
(out / "index.html").write_text(f"""<!doctype html><meta charset=utf-8>
<meta name=viewport content="width=device-width, initial-scale=1"><title>Branches, tiles and transforms</title>
<style>
body{{max-width:810px;margin:5vw auto;padding:0 20px;background:#faf9f5;color:#172e31;font:17px/1.55 system-ui}}
h1,h2{{line-height:1.1;letter-spacing:-.035em;margin:1.4em 0 .5em}}h1{{font-size:clamp(30px,5vw,50px)}}
a,small{{color:#006963}}a{{margin-right:18px}}
table{{width:100%;font-size:15px;font-variant-numeric:tabular-nums;border-collapse:collapse}}
th,td{{text-align:right;padding:9px 4px;border-bottom:1px solid #cad4cf}}td:first-child,th:first-child{{text-align:left}}
</style><nav><a href="/">Gallery</a><a href="/renderer-warps/">Previous profile</a><a href="results.json">Measurements</a></nav>
<h1>Branches, tiles and transforms</h1>
<small>ENDYMION · RTX 3090 · 32 MIXED PROGRAMS · 4 WORKERS</small>
<p><strong>{base / both:.2f}× throughput</strong> with both changes enabled. Median render time fell {1 - both / base:.1%}.</p>
<table><tr><th>Enabled changes</th><th>Median s</th><th>Range s</th><th>Images/s</th></tr>{rows}</table>
<p>Four warm runs per configuration in rotating order using the same worker pool, prepared plans and 16-lane executor.
Timing ends at CUDA synchronization and excludes decoding and reward scoring.</p>
<p>C++ generates ordered branch and tile segments. CUDA handles direct and multiresolution sampling, hyperbolic folding and inverse velocity transforms. PyTorch still computes coordinate derivatives.
Nsight Systems attributed {launches("prior"):,} launches to scalar and velocity transforms in the previous trace and {launches("summary"):,} in this one. Dispatch attribution can include worker finalization.</p>
<h2>Remaining costs</h2>
<table><tr><th>Replayed work</th><th>Median saved, ms</th><th>Range, ms</th></tr>{replay}</table>
<p>Isocontour extraction is the next candidate for a C++ implementation. Each replay reused exact stage outputs for the same inputs and checked all final pixels. These are optimistic estimates from three paired rounds. Savings overlap. Ranges crossing zero are inconclusive.</p>
<h2>Pixel checks</h2>
<p>All 16 timed renders matched the saved JavaScript reference. Eight additional controls also matched.
Separate tests compared 18 ordered geometry cases and 28 CUDA transform cases against the previous implementations.</p>""")
