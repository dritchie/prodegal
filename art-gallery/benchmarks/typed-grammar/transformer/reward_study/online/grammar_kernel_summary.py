"""Local summary of grammar_kernel_replay.py stdout, run from online/."""
import gzip,json
import numpy as np
from operation_groups import family
from pathlib import Path
from PIL import Image
from scipy.stats import spearmanr
import sys
spatial='--spatial' in sys.argv
out=Path('../../../../../dist/graph-training/rloo/keeper-e10/kernel-replay-v1')
if spatial:out=out.with_name('kernel-spatial-v1')
out.mkdir(exist_ok=True)
records=[]
for line in open(out.name+'/scores.jsonl'):
    d=json.loads(line)
    n,j=d['step'],d['batch']
    p=(Path('grammar_continuous9')/str(n)/'reuse' if n else Path('grammar_pilot250/initial'))/f'eval{j}'
    rows=json.load(gzip.open(p/'rows.gz'))
    ix=d['ix']
    ops=[{family(k) for k in rows[i]['ops']} for i in ix]
    features=d['kernels']
    u={k:np.array(x[0]) for k,x in features.items()}
    assert all(np.isfinite(x).all() for x in u.values())
    policies={'live':u['live']}
    for k in u:
        if k!='live':policies[k]=(u['live']+u[k])/2
    if not spatial:policies['trio']=(u['live']+u['early']+u['graph'])/3
    if not spatial:policies['all']=sum(u[k] for k in ['live','early','gray','shape','graph','counts'])/6
    for k,x in policies.items():
        stats={}
        for op in ['curl','relief','displace','traceFlow','iridescent','hybrid']:
            m=np.array([op in o for o in ops])
            if m.all() or not m.any():continue
            gap=lambda v: v[m].mean()-v[~m].mean()
            stats[op]=gap(x)
            if k in features:
                stats['nn'+op]=gap(m[features[k][1]].astype(float))
                stats['solo'+op]=gap(u[k])
        stats.update(batch=j,top=np.mean(['curl' in ops[i] for i in x.argsort()[-20:]]),delta=x.argsort().argsort()-policies['live'].argsort().argsort(),n=n,k=k,rho=spearmanr(x,d['score']).statistic,q=np.array(d['score'])[x.argsort()[-20:]].mean(),nodes=np.array(d['nodes'])[x.argsort()[-20:]].mean(),sd=x.std(),flat=(np.array(d['score'])[x.argsort()[-20:]]<.02).mean(),paths=[p/f'{i}.webp' for i in ix],shift=x-policies['live'],ops=ops,score=d['score'])
        records.append(stats)
def avg(k,steps,key):
    return np.mean([r[key] for r in records if r['k']==k and r['n'] in steps and key in r])
recent=[5000,5250,5500,5750]
fields='nncurl solocurl curl relief displace traceFlow iridescent hybrid rho q nodes sd flat'.split()
for k in ([] if spatial else policies):
    print(k,*[round(avg(k,recent,f),3) if k not in ('all','trio') or f not in fields[:2] else '-' for f in fields], 'by step',*[round(avg(k,[n],'curl'),3) for n in [250,2500,4500]+recent])
print(sum(len(r['ops']) for r in records if r['k']=='live'),sum(len(r['ops']) for r in records if r['k']=='live' and r['n'] in recent))

def changes(k):
    return sorted([(int(r['delta'][i]),str(path),r['score'][i],r['ops'][i]) for r in records if r['k']==k and r['n'] in recent for i,path in enumerate(r['paths'])])
draws=[(r,i) for r in records if r['n'] in recent and r['k']=='live' for i,x in enumerate(r['score']) if x>=.3]
sample=[draws[i] for i in np.random.default_rng(93).choice(len(draws),120,replace=False)]
im=Image.new('RGB',(900,1080))
for j,(r,i) in enumerate(sample):
    im.paste(Image.open(r['paths'][i]).resize((90,90)),(90*(j%10),90*(j//10)))
im.save('/tmp/vortices9.jpg')
# Exploratory visual flags from a shuffled sheet, before viewing individual labels.
flags=[6,27,57,61,69,88,93,96,117]
if spatial:
    from grammar_spatial_report9 import publish
    publish(records,sample,flags,out,avg,recent)
    sys.exit()
for k in policies:
    matches={(r['n'],r['batch']):r for r in records if r['k']==k}
    diff=[matches[r['n'],r['batch']]['delta'][i] for r,i in sample]
    print(k, np.array(diff)[flags],round(np.mean(np.array(diff)[flags]),2),round(np.mean(diff),2))
print([('curl' in sample[j][0]['ops'][sample[j][1]]) for j in flags])
labels=dict(live='Live DINO',rgb='RGB control',early='DINO block 4',gray='Grayscale DINO',shape='Edge orientations',graph='Epoch 9 transformer',counts='Operation counts',trio='Live + block 4 + graph',all='All six')
html="""<!doctype html><meta charset=utf-8><title>Kernel replay · 5750</title>
<style>body{margin:3% auto;max-width:1140px;padding:16px;background:#faf9f4;color:#173933;font:16px/1.5 system-ui}h1,h2{font:34px Georgia}h2{font-size:26px;margin-top:34px}table{width:100%;border-collapse:collapse;background:white}td,th{padding:8px;border-bottom:1px solid #ddd;text-align:right}td:first-child,th:first-child{text-align:left}th{background:#dfede6}section{display:grid;grid-template-columns:repeat(auto-fit,minmax(125px,1fr));gap:8px}img{width:100%;display:block}a{color:inherit;font-size:14px}p{max-width:860px}select{font:inherit;padding:6px}</style>
<a href="../continuous9-trends.html?step=5750">← Step 5,750 trends</a>
<h1>Does graph diversity reduce visual repetition?</h1>
<p>Across 2,041 successful draws at steps 5,000–5,750, adding a graph kernel lowered the mean advantage of curl graphs. Some conspicuous swirls moved up in rank. Click any image to inspect the saved 384 px evaluation.</p>
<p>Each gap compares mean training advantage with and without the operation, averaged across 16 batches. Top 20 shows curl prevalence among the 20 highest advantages per batch. Score is their mean classifier prediction. These are offline estimates without human ratings.</p>
<table><tr><th>Kernel added</th><th>Curl gap</th><th>Relief</th><th>Displace</th><th>Trace flow</th><th>Hybrid</th><th>Top 20</th><th>Score</th></tr>"""
for k in labels:
    html+=f'<tr><td>{labels[k]}</td>'+''.join(f'<td>{avg(k,recent,f):+.3f}</td>' for f in fields[2:6]+['hybrid'])+''.join(f'<td>{avg(k,recent,f):.1%}</td>' for f in ['top','q'])+'</tr>'
html+='''</table><p>Two-way mixtures split the log determinant equally with live DINO. Larger mixtures use equal weights. The RGB control changes only the centering sample. All added kernels use epoch 9 evaluation means. Graph features average frozen hidden states at operation tokens. Counts use square roots of family counts. Edge features pool orientation histograms at three scales.</p>
<h2>Inspect rank changes</h2><select onchange="document.querySelectorAll('article').forEach(a=>a.hidden=a.id!==this.value)">'''
order=['graph']+[k for k in labels if k not in ('graph','live')]
for k in order:html+=f'<option value="{k}">{labels[k]}</option>'
html+='</select><p>Positive numbers mean the draw moved up within its original batch. The nine examples below were flagged visually in a shuffled sample of 120 draws scoring at least 30%. This small exploratory check includes similar draws across checkpoints.</p>'
def tile(path,delta,ops):
    file=out/('-'.join(Path(path).parts[1:]))
    if not file.exists():file.write_bytes(Path(path).read_bytes())
    return f'<a href="{file.name}"><img loading="lazy" src="{file.name}">{delta:+d} · {"curl" if "curl" in ops else "no curl"}</a>'
for k in order:
    data=changes(k)
    lookup={p:v for v,p,_,_ in data}
    html+=f'<article id="{k}" {"" if k=="graph" else "hidden"}><section>'
    for j in flags:
        r,i=sample[j]
        path=r['paths'][i]
        html+=tile(path,lookup[str(path)],r['ops'][i])
    html+='</section>'
    for title,items in [('Largest rises',data[::-1][:14]),('Largest drops',data[:14])]:
        html+=f'<h2>{title}</h2><section>'+''.join(tile(p,v,o) for v,p,_,o in items)+'</section>'
    html+='</article>'
(out/'index.html').write_text(html)
