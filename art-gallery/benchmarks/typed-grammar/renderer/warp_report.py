"""Publish the local Endymion fracture and deformation benchmark."""

import json
import sys
from pathlib import Path
from statistics import median

src = Path(sys.argv[1])
out = Path(__file__).resolve().parents[3] / "dist/renderer-warps"
out.mkdir(exist_ok=True)
data = {
    k: json.loads((src / f"{k}.json").read_text())
    for k in (
        "paired",
        "replay",
        "transforms",
        "trace",
        "summary",
        "solo_summary",
        "final",
    )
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
    ("fracture", "Native fracture"),
    ("deform", "CUDA deformation"),
    ("both", "Both changes"),
]:
    v = pairs[k]
    assert len(v) == 4
    m = median(v)
    rows += f"<tr><td>{name}</td><td>{m:.3f}</td><td>{min(v):.3f} – {max(v):.3f}</td><td>{32 / m:.2f}</td></tr>"
replay = ""
for key in ("replay", "transforms"):
    d = data[key]
    for k, v in d.items():
        if not k:
            continue
        assert len(v) == 3
        saving = median(x - y for x, y in zip(d[""], v, strict=True))
        label = (
            k.replace("stage:deform", "deformation")
            .replace("velocity:transform", "velocity-transform")
            .replace(" ", " + ")
            .replace("velocity-transform", "velocity transform")
        )
        replay += f"<tr><td>{label}</td><td>{saving * 1000:.0f} ms</td></tr>"
old, new = [data[k]["ops"] for k in ("solo_summary", "summary")]
(out / "results.json").write_text(json.dumps(data, indent=1))
(out / "index.html").write_text(f"""<!doctype html><meta charset=utf-8>
<meta name=viewport content="width=device-width, initial-scale=1"><title>Fracture and deformation</title>
<style>
body{{max-width:810px;margin:5vw auto;padding:0 20px;background:#faf9f5;color:#172e31;font:17px/1.55 system-ui}}
h1,h2{{line-height:1.1;letter-spacing:-.035em;margin:1.4em 0 .5em}}h1{{font-size:clamp(30px,5vw,50px)}}
a,small{{color:#006963}}a{{margin-right:18px}}
table{{width:100%;font-size:15px;font-variant-numeric:tabular-nums;border-collapse:collapse}}
th,td{{text-align:right;padding:9px 4px;border-bottom:1px solid #cad4cf}}td:first-child,th:first-child{{text-align:left}}
</style><nav><a href="/">Gallery</a><a href="/renderer-particles/">Native particles</a><a href="results.json">Measurements</a></nav>
<h1>Fracture and deformation</h1>
<small>ENDYMION · RTX 3090 · 32 MIXED PROGRAMS · 4 WORKERS</small>
<p><strong>{base / both:.2f}× throughput</strong> with both changes enabled. Median batch time fell {1 - both / base:.1%}.</p>
<table><tr><th>Enabled changes</th><th>Median s</th><th>Range s</th><th>Images/s</th></tr>{rows}</table>
<p>Four warm runs per configuration in rotating order, using the same worker pool, prepared plans and 16-lane executor.
Timing ends at CUDA synchronization and excludes decoding and reward scoring.</p>
<h2>Where the savings came from</h2>
<p>C++ now handles ordered cracks, region labels and edge coverage. CUDA shares one deformation map across aligned channels and fuses iterative flow, curl and mipmap sampling.
Nsight Systems recorded {old["stage:deform"][0]:,} deformation launches in the prior profile and {new["stage:deform"][0]:,} now. Total launches fell from {sum(v[0] for v in old.values()):,} to {sum(v[0] for v in new.values()):,}. Dispatch attribution can include adjacent worker finalization.</p>
<h2>Remaining costs</h2>
<table><tr><th>Replayed work</th><th>Median saving</th></tr>{replay}</table>
<p>Each replay reuses exact stage outputs from the same plans. The geometry and transform tests each used three rounds paired with a full render. Differences include scheduling effects. Savings overlap and represent optimistic estimates.</p>
<h2>Pixel checks</h2>
<p>All 16 timed renders matched the JavaScript reference. The complete run also matched the eight controls.
Separate tests compared ordered crack segments, six region grids and 24 CUDA deformation grids against the previous implementations.</p>""")
