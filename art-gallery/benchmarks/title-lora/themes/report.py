import json, statistics, html, collections
from pathlib import Path
base=Path(__file__).resolve().parent.parent
out=base.parents[1]/'dist/title-theme-results'
out.mkdir(exist_ok=True)
old=json.loads((base/'work/cuda-expanded-comparison-v1/evaluation.json').read_text())
new=json.loads((base/'work/theme-eval.json').read_text())
assert all(old[k]==new[k] for k in ('artworks','prompt','sampling','test_examples'))
models={'Original 0.8B':old['models']['full'],'Theme 0.8B':new['models']['theme'],'Stock 4B':old['models']['qwen4b']}
metrics=models['Theme 0.8B']['provenance']['best']
new['models']=models
(out/'results.json').write_text(json.dumps(new,indent=2))
esc=html.escape
page="""<!doctype html><meta charset=utf-8><meta name=viewport content="width=device-width, initial-scale=1"><title>Theme supervision · Results</title>
<style>
body{background:#111216;color:#efede9;max-width:1240px;margin:4% auto;padding:0 4%;font:16px/1.55 system-ui}
h1,h2{font:normal 34px Georgia}h2{font-size:24px}a,summary,strong,h3{color:#ebbc8b}p{max-width:88ch;color:#c3c5cd}table{width:100%;text-align:left;border-collapse:collapse}td,th{padding:10px;border-bottom:1px solid #414249}section{border-top:1px solid #474850;margin:36px 0;padding-top:18px}article{display:flex;gap:28px}img{width:27%;object-fit:contain;align-self:start}ul{columns:2;list-style:none;padding:0;margin:0;color:#c3c5cd}li{break-inside:avoid}.grid{display:grid;grid-template-columns:repeat(3,1fr);gap:14px;margin-top:18px}.grid div{background:#1e2026;border-radius:9px;padding:16px;font:20px/1.4 Georgia}h3{font:600 15px system-ui;margin:0}summary{cursor:pointer}small{color:#efad85}
@media(max-width:800px){article{display:block}img{width:60%}ul{columns:1}.grid{grid-template-columns:1fr}table{font-size:12px}td,th{padding:4px}}
</style>
<h1>Does learning themes improve titles?</h1>
<p>48 held-out artworks · 3 samples per model · Original 16 titles shown with each image</p>
<table><tr><th>Model</th><th>Median time</th><th>Words per title</th><th>Bank copies</th><th>Test loss ↓</th></tr>"""
for label,m in models.items():
    g=m['generations']
    assert len(g)==144
    words=statistics.mean(len(r['text'].split()) for r in g)
    s=m['summary']
    page+=f"<tr><td>{label}</td><td>{s['median_seconds']*1000:.0f} ms</td><td>{words:.2f}</td><td>{s['exact_bank_copies']} / 144</td><td>{m['test_nll']:.3f}</td></tr>"
    print(label,words,s,m['test_nll'])
page+=f"""</table><p>Warm single-title generation on endymion’s RTX 3090 at 200 W, including prompt processing and decoding. Model loading and tokenization are excluded. Original 0.8B and 4B results come from the previous run with the same inputs, sampling settings and seeds. Test loss measures how well a model predicts original titles.</p>
<a href="../title-themes/">Browse all 1,000 themes</a>
<details><summary>Training protocol</summary>
<p>Fresh rank-16 LoRA on Qwen 3.5 0.8B. Each epoch mixes 12,800 original title examples with 800 theme summaries. The 100 validation and 100 test artworks contributed no training examples. Title validation loss selected step {metrics['step']}. All models receive just the original title prompt and 16 titles. The theme shown here is for review only.</p>
<a href="results.json">Raw results</a></details>"""
themes=json.loads((base/'themes/themes.json').read_text())
for art in new['artworks']:
    n=art['number']
    assert (out.parent/'title-bank'/art['image']).exists()
    page+=f"""<section id="art-{n}"><h2>Artwork {n}</h2><p>{esc(themes[str(n)])}</p><article><img loading=lazy alt="Artwork {n}" src="../title-bank/{art['image']}"><ul>"""+''.join('<li>'+esc(t)+'</li>' for t in art['titles'])+'</ul></article><div class=grid>'
    for label,m in models.items():
        rows=[r for r in m['generations'] if r['number']==n]
        assert [r['sample'] for r in rows]==[0,1,2]
        page+='<div><h3>'+label+'</h3>'
        for r in rows:
            page+='<br>'+esc(r['text'])+(' <small>Bank copy</small>' if r['exact_bank_copy'] else '')+'<br>'
        page+='</div>'
    page+='</div></section>'
(out/'index.html').write_text(page)
