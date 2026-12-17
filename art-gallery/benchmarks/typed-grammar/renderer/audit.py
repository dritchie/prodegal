"""Create a static, local report from a complete corpus.py run."""

import json
import sys
from html import escape
from pathlib import Path

import torch
from PIL import Image

from corpus import dist, files
from oracle import Oracle

out = dist / "renderer-audit"
# Keep the original precision regressions visible even when they match.
precision_cases = [
    "100-0100",
    "100-0248",
    "100-0434",
    "100-0653",
    "85-0001",
    "85-0440",
    "85-0301",
    "100-0288",
    "100-0110",
]
examples = [
    "100-0053",
    "100-0100",
    "100-0107",
    "100-0579",
    "100-0716",
    "100-0911",
    "85-0112",
    "85-0386",
]


def summarize(path):
    rows = [json.loads(line) for line in Path(path).read_text().splitlines()]
    names = {p.stem for p in files}
    if len(rows) != len(names) or {r["name"] for r in rows} != names:
        raise ValueError("Provide exactly one result for every saved program")
    return sorted(rows, key=lambda r: (-r.get("mean", 256), -r.get("maximum", 256), r["name"]))


def main(path):
    torch.set_num_threads(2)
    rows = summarize(path)
    good = [r for r in rows if "error" not in r]
    errors = [r for r in rows if "error" in r]
    exact = sum(r["maximum"] == 0 for r in good)
    one = sum(r["maximum"] == 1 for r in good)
    count = len(good)
    out.mkdir(exist_ok=True)
    if not count:
        raise ValueError("No completed comparisons")
    maximum = max(r["maximum"] for r in good)
    mean = sum(r["mean"] for r in good) / count
    pixels = sum(r["changed"] for r in good)
    print(len(rows), count, exact, one, maximum, mean, pixels)
    html = f"""<!doctype html><html lang="en"><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Graph renderer · CPU parity</title>
<style>
:root{{color-scheme:dark}}*{{box-sizing:border-box}}body{{font:16px/1.55 system-ui;background:#141619;color:#eef1ef;margin:0 auto;padding:38px 20px 80px;max-width:990px}}
a{{color:#a6dec9;text-underline-offset:4px}}nav{{display:flex;gap:20px;flex-wrap:wrap}}h1{{font-size:clamp(30px,5vw,52px);letter-spacing:-.045em;margin:36px 0 0}}h2{{margin:48px 0 8px;letter-spacing:-.02em}}
p,small,figcaption{{color:#bdc4c6}}p{{max-width:72ch}}small{{font-size:14px}}
.metrics{{display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:12px;margin:24px 0}}
.metrics div{{background:#21252a;padding:16px;border-radius:10px}}strong{{display:block;font-size:30px;font-variant-numeric:tabular-nums}}
.bar{{height:9px;background:#e99475;display:flex;border-radius:5px;overflow:hidden}}.bar i{{background:#87ceb5}}.bar b{{background:#e6ce8b}}
figure{{margin:0;padding:22px 0;border-top:1px solid #3a4147;display:flex;gap:26px;align-items:center;flex-wrap:wrap}}
img{{width:min(576px,100%);height:auto;display:block}}figcaption{{font-size:14px;min-width:170px}}figcaption a{{font-size:18px}}
details{{padding:14px 0;border-top:1px solid #3a4147}}summary{{cursor:pointer}}table{{border-collapse:collapse;width:100%;font-variant-numeric:tabular-nums;font-size:14px}}
td,th{{border-bottom:1px solid #34383e;padding:8px;text-align:right}}td:first-child,th:first-child{{text-align:left}}
</style><nav><a href="/">Gallery</a><a href="/graph-training/">Training review</a><a href="results.json">Results JSON</a></nav>
<h1>Graph renderer parity</h1>
<p>CPU · 192 × 192 · {len(rows)} saved transformer programs. Each comparison uses the same graph and seeds in the gallery’s JavaScript renderer and the Python renderer. The Python path uses PyTorch and ordered CPU routines.</p>
<div class="metrics"><div><small>Rendered</small><strong>{count} / {len(rows)}</strong></div>
<div><small>Pixel-perfect</small><strong style="color:#87ceb5">{exact}</strong></div>
<div><small>Off by at most 1¹</small><strong style="color:#e6ce8b">{one}</strong></div>
<div><small>Off by more than 1</small><strong style="color:#e99475">{count - one - exact}</strong></div></div>
<div class="bar"><i style="width:{100 * exact / count}%"></i><b style="width:{100 * one / count}%"></b></div>
<p>¹ Excludes exact matches. Differences use absolute RGB channel values on a 0–255 scale.
The largest channel difference was {maximum}. The mean across all rendered channels was {mean:.7f}. In total, {pixels:,} of {count * 192 * 192:,} pixels changed.</p>
<p>Stipple selection, filament tracing and guided blending run on the selected PyTorch device. Ordered growth, topology, flame orbits and Physarum still use the CPU, as in the gallery. See the <a href="/renderer-profile/">CUDA profile</a> for the original profile and the <a href="/renderer-dag/">batched replay</a> for the current CUDA comparison.</p>
<p>These are saved survivors from the training review. This checks fidelity on CPU. It does not establish GPU performance, reward agreement or visual quality.</p>"""
    if errors:
        html += "<h2>Execution failures</h2>" + "".join(
            f"<p>{r['name']} · {escape(r['error'])}</p>" for r in errors
        )
    html += """<h2>Matched renders</h2><p>Each strip shows JavaScript on the left, Python in the center and absolute difference amplified 32× on the right. Larger mean errors appear first. Select a graph ID to inspect its program.</p>"""
    examples_set = set(
        examples
        + precision_cases
        + [r["name"] for r in good if r["maximum"] > 1]
        + ["85-0308", "100-0984", "85-0293"]
    )
    with Oracle() as r:
        inventory = r.request("inventory")
        for row in good:
            name = row["name"]
            if name not in examples_set:
                continue
            g = json.loads((dist / "graph-training" / f"{name}.json").read_text())
            ref = r.reference(g)
            got = r.render([g])[0][0].permute(1, 2, 0)
            diff = (ref.int() - got.int()).abs()
            if int(diff.max()) != row["maximum"] or float(diff.double().mean()) != row["mean"]:
                raise ValueError("Inconsistent replay for " + name)
            strip = torch.cat([ref, got, (diff * 32).clamp_max(255).byte()], 1)
            Image.fromarray(strip.numpy()).save(out / f"{name}.png")
            html += f"""<figure><img src="{name}.png" width="576" height="192" loading="lazy" alt="Comparison for {name}"><figcaption><a href="/graph-training/{name}.json">{name}</a><br>Changed pixels {row["changed"]:,}<br>Max {row["maximum"]} · Mean {row["mean"]:.6f}</figcaption></figure>"""
    html += "<h2>Active grammar</h2><p>The focused suite checks these operation names against the live gallery inventory. Some names appear in several contexts.</p>"
    for family, ops in inventory.items():
        html += f"<details><summary>{family.capitalize()} ({len(ops)})</summary><p>{escape(', '.join(ops))}</p></details>"
    html += "<h2>All comparisons</h2><details><summary>Browse by descending mean error</summary><table><tr><th>Graph</th><th>Changed pixels</th><th>Max</th><th>Mean</th></tr>"
    for row in good:
        name = row["name"]
        html += f"""<tr><td><a href="/graph-training/{name}.json">{name}</a></td><td>{row["changed"]}</td><td>{row["maximum"]}</td><td>{row["mean"]:.7f}</td></tr>"""
    (out / "results.json").write_text(json.dumps(rows, indent=1) + "\n")
    (out / "index.html").write_text(html + "</table></details></html>\n")


if __name__ == "__main__":
    main(sys.argv[1])
