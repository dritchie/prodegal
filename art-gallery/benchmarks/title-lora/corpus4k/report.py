import json, statistics, html, collections
from pathlib import Path
base=Path(__file__).resolve().parent.parent
out=base.parents[1]/'dist/title-4k-results'
out.mkdir(exist_ok=True)
old=json.loads((base/'work/cuda-expanded-comparison-v1/evaluation.json').read_text())
new=json.loads((base/'work/corpus4k-eval.json').read_text())
assert all(old[k]==new[k] for k in ('artworks','prompt','sampling','test_examples'))
models={'Original 0.8B':old['models']['full'],'4,000-artwork 0.8B':new['models']['corpus4k'],'Stock 4B':old['models']['qwen4b']}
metrics=models['4,000-artwork 0.8B']['provenance']['best']
new['models']=models

esc=html.escape
page="""<!doctype html><meta charset=utf-8><meta name=viewport content="width=device-width, initial-scale=1"><title>Expanded corpus · Results</title>
<style>
body{background:#111216;color:#efede9;max-width:1240px;margin:4% auto;padding:0 4%;font:16px/1.55 system-ui}
h1,h2{font:normal 34px Georgia}h2{font-size:24px}a,summary,strong,h3{color:#ebbc8b}p{max-width:88ch;color:#c3c5cd}table{width:100%;text-align:left;border-collapse:collapse}td,th{padding:10px;border-bottom:1px solid #414249}section{border-top:1px solid #474850;margin:36px 0;padding-top:18px}article{display:flex;gap:28px}img{width:27%;object-fit:contain;align-self:start}ul{columns:2;list-style:none;padding:0;margin:0;color:#c3c5cd}li{break-inside:avoid}.grid{display:grid;grid-template-columns:repeat(3,1fr);gap:14px;margin-top:18px}.grid div{background:#1e2026;border-radius:9px;padding:16px;font:20px/1.4 Georgia}h3{font:600 15px system-ui;margin:0}summary{cursor:pointer}small{color:#efad85}
@media(max-width:800px){article{display:block}img{width:60%}ul{columns:1}.grid{grid-template-columns:1fr}table{font-size:12px}td,th{padding:4px}}
</style>
<h1>Does a larger corpus improve titles?</h1>
<p>48 held-out artworks · 3 samples per model · Original 16 titles shown with each image</p>
<table><tr><th>Model</th><th>Median time</th><th>Words per title</th><th>Bank copies</th><th>Test loss ↓</th></tr>"""
bank={t.casefold() for r in json.loads((base/'work/4k-titles.json').read_text())['rows'] for t in r['titles']}
for label,m in models.items():
    for r in m['generations']:
        r['exact_bank_copy']=r['text'].strip('"').casefold() in bank
    m['summary']['exact_bank_copies']=sum(r['exact_bank_copy'] for r in m['generations'])
    g=m['generations']
    assert len(g)==144
    words=statistics.mean(len(r['text'].split()) for r in g)
    s=m['summary']
    page+=f"<tr><td>{label}</td><td>{s['median_seconds']*1000:.0f} ms</td><td>{words:.2f}</td><td>{s['exact_bank_copies']} / 144</td><td>{m['test_nll']:.3f}</td></tr>"
    print(label,words,s,m['test_nll'])
page+=f"""</table><p>Warm single-title generation on endymion’s RTX 3090 at 200 W, including prompt processing and decoding. Model loading and tokenization are excluded. Original 0.8B and 4B results come from the previous run with the same inputs, sampling settings and seeds. Test loss measures how well a model predicts original titles.</p>
<a href="../title-4k/">Browse the 4,000 artworks and titles</a>
<details><summary>Training protocol</summary><p>Fresh rank-16 LoRA on Qwen 3.5 0.8B. Each epoch includes 60,800 title targets across 3,800 artworks, with 8–15 shuffled sibling titles per prompt. The original validation and test groups each contain 100 artworks. Title validation loss selected step {metrics['step']}. At evaluation each model receives 16 titles in the same order.</p>
<a href="results.json">Raw results</a></details>"""

for art in new['artworks']:
    n=art['number']
    assert (out.parent/'title-bank'/art['image']).exists()
    page+=f"""<section id="art-{n}"><h2>Artwork {n}</h2><article><img loading=lazy alt="Artwork {n}" src="../title-bank/{art['image']}"><ul>"""+''.join('<li>'+esc(t)+'</li>' for t in art['titles'])+'</ul></article><div class=grid>'
    for label,m in models.items():
        rows=[r for r in m['generations'] if r['number']==n]
        assert [r['sample'] for r in rows]==[0,1,2]
        page+='<div><h3>'+label+'</h3>'
        for r in rows:
            page+='<br>'+esc(r['text'])+(' <small>Bank copy</small>' if r['exact_bank_copy'] else '')+'<br>'
        page+='</div>'
    page+='</div></section>'
(out/'index.html').write_text(page)

(out/'results.json').write_text(json.dumps(new,indent=2))
