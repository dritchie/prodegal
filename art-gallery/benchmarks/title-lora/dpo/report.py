import json, statistics, html, collections
from pathlib import Path
base=Path(__file__).resolve().parent.parent
out=base.parents[1]/'dist/title-dpo-results'
out.mkdir(exist_ok=True)
old=json.loads((base/'work/cuda-expanded-comparison-v1/evaluation.json').read_text())
new=json.loads((base/'work/dpo-eval.json').read_text())
assert all(old[k]==new[k] for k in ('artworks','prompt','sampling','test_examples'))
models={'Original 0.8B':old['models']['full'],'DPO 0.8B':new['models']['dpo'],'Stock 4B':old['models']['qwen4b']}
metrics=models['DPO 0.8B']['provenance']['best']
new['models']=models
(out/'results.json').write_text(json.dumps(new,indent=2))
esc=html.escape
page="""<!doctype html><meta charset=utf-8><meta name=viewport content="width=device-width, initial-scale=1"><title>Title preferences · DPO results</title>
<style>
body{background:#111216;color:#efede9;max-width:1240px;margin:4% auto;padding:0 4%;font:16px/1.55 system-ui}
h1,h2{font:normal 34px Georgia}h2{font-size:24px}a,summary,strong,h3{color:#ebbc8b}p{max-width:88ch;color:#c3c5cd}table{width:100%;text-align:left;border-collapse:collapse}td,th{padding:10px;border-bottom:1px solid #414249}section{border-top:1px solid #474850;margin:36px 0;padding-top:18px}article{display:flex;gap:28px}img{width:27%;object-fit:contain;align-self:start}ul{columns:2;list-style:none;padding:0;margin:0;color:#c3c5cd}li{break-inside:avoid}.grid{display:grid;grid-template-columns:repeat(3,1fr);gap:14px;margin-top:18px}.grid div{background:#1e2026;border-radius:9px;padding:16px;font:20px/1.4 Georgia}h3{font:600 15px system-ui;margin:0}summary{cursor:pointer}small{color:#efad85}
@media(max-width:800px){article{display:block}img{width:60%}ul{columns:1}.grid{grid-template-columns:1fr}table{font-size:12px}td,th{padding:4px}}
</style>
<h1>Do preferences improve the titles?</h1>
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
<details><summary>Training and calibration</summary>
<p>The 48 ratings gave 38 direct choices and 10 double rejections. Each double rejection yielded two comparisons against other candidates. Agents judged the remaining pairs. Two reviewers generally used four of the original titles as context, which may have missed some nuances. Each training prompt contained all 16. No 4B titles entered training.</p>
<p>One epoch from the original step-800 rank-16 adapter, learning rate 0.000005, β = 0.1, batch size 16. {metrics['train']} pairs from 720 artworks, {metrics['seconds']/60:.1f} minutes including reference scoring. On {metrics['holdout']} agent-rated pairs from 80 artworks excluded from DPO but seen during earlier supervised training, the preferred title gained relative likelihood in {metrics['fraction_improved']:.1%} of pairs. Preference loss went from 0.693 to {metrics['loss']:.3f}. These figures do not measure human win rate.</p>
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
