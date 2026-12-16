import json,html
from pathlib import Path
base=Path(__file__).resolve().parent.parent
out=base.parents[1]/'dist/title-4k-long'
out.mkdir(exist_ok=True)
old=json.loads((base/'work/corpus4k-eval.json').read_text())
new=json.loads((base/'work/long-eval.json').read_text())
assert all(old[k]==new[k] for k in ['artworks','sampling','prompt'])
models={'3600':old['models']['corpus4k'],**new['models']}
models=dict(sorted(models.items(),key=lambda item:int(item[0])))
metrics=[]
for name in ['4k-metrics','long-metrics']:
    batch=[]
    for row in map(json.loads,(base/f'work/{name}.jsonl').read_text().splitlines()):
        if row['kind']=='train':batch.append(row)
        if row['kind']=='validation' and batch:
            metrics.append([row['step'],row['epoch'],sum(r['tokens']*r['loss'] for r in batch)/sum(r['tokens'] for r in batch),row['loss']])
            batch=[]
print(metrics[-21:])
page="""<!doctype html><meta charset=utf-8><meta name=viewport content="width=device-width,initial-scale=1"><title>Six epochs · Title training</title>
<style>body{background:#111216;color:#eee;max-width:1280px;margin:4% auto;padding:0 4%;font:16px/1.6 system-ui}h1,h2{font:32px Georgia}summary,b,a{color:#edbd88;cursor:pointer}table{width:100%;text-align:left}td,th{border-bottom:1px solid #41414b;padding:6px}article{display:flex;align-items:center;gap:24px;margin:24px 0}img{width:24%}ul{columns:2;list-style:none;padding:0}li{break-inside:avoid}section{border-top:1px solid #494952;margin:38px 0}.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(205px,1fr));gap:12px}.grid div{background:#212228;padding:14px;border-radius:8px}p{font:19px/1.45 Georgia}svg{width:100%;max-width:920px}@media(max-width:700px){article{display:block}img{width:50%}ul{columns:1}table{font-size:12px}}</style>
<h1>What changes after epoch two?</h1>
48 matched artworks · Three samples per checkpoint · Same prompt and seeds<br>
Training continued from step 4,800 through epoch six. The original learning rate decayed to 0.00001 at epoch three and stayed there. The original best checkpoint is shown first.
<h2>Loss on held-out titles</h2>
<svg viewBox="0 0 920 230">"""
x=lambda step:65+(step-3600)/7800*810
y=lambda loss:195-(loss-2.33)*1400
data=[r for r in metrics if r[0]>=3600]
for v in [2.33,2.36,2.39,2.42,2.45]:
    page+=f'<text x="10" y="{y(v)+5}" fill="#ddd">{v}</text><path d="M65 {y(v)}h810" stroke="#35353a"/>'
for s in (3600,5700,7600,9500,11400):
    page+=f'<text x="{x(s)}" y="222" text-anchor="middle" fill="#ddd">{s}</text>'
page+='<polyline stroke="#edbd88" stroke-width="3" fill="none" points="'+' '.join(f'{x(s)},{y(v)}' for s,e,t,v in data)+'"/></svg>'
page+='<table><tr><th>Step</th><th>Epoch</th><th>Training</th><th>Validation</th><th>Test</th><th>Median ms</th></tr>'
for s,m in models.items():
    _,e,t,v=next(r for r in metrics if r[0]==int(s))
    assert len(m['generations'])==144
    page+=f"<tr><td>{s}</td><td>{e:.2f}</td><td>{t:.4f}</td><td>{v:.4f}</td><td>{m['test_nll']:.4f}</td><td>{1000*m['summary']['median_seconds']:.0f}</td></tr>"
    print(s,m['test_nll'],m['summary'])
page+='</table>Training loss averages tokens since the preceding check. Warm RTX 3090 timings include prompt processing and decoding. Step 3,600 uses the original benchmark. <a href="results.json">Raw results</a>'
for a in old['artworks']:
    n=a['number']
    page+=f"""<section id="art-{n}"><h2>Artwork {n}</h2><article><img loading=lazy alt="Artwork {n}" src="../title-bank/{a['image']}"><ul>"""+''.join('<li>'+html.escape(t)+'</li>' for t in a['titles'])+'</ul></article><div class=grid>'
    for s,m in models.items():
        g=[r for r in m['generations'] if r['number']==n]
        assert len(g)==3
        page+=f'<div><b>Step {s}</b>'+''.join('<p>'+html.escape(r['text'])+'</p>' for r in g)+'</div>'
    page+='</div></section>'
(out/'index.html').write_text(page)
new.update(models=models,loss_history=metrics)
(out/'results.json').write_text(json.dumps(new))
