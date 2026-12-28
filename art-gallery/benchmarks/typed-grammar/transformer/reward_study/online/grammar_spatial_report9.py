import numpy as np

def publish(records,sample,flags,out,avg,recent):
    selected=[5,31,60,114,126,128,131,167,181,275,305,310,313,382,408,416,418,448,484,493,510]
    labels=dict(live='Live',rgb='RGB control',early='4 · global',grid2='4 · 2×2',grid4='4 · 4×4',local='4 · local',relations='4 · pairwise',mid='8 · global',midgrid='8 · 4×4',midlocal='8 · local',midrelations='8 · pairwise')
    metrics={}
    latest=[r for r in records if r['k']=='live' and r['n']==6000]
    check=[(latest[i//128],i%128) for i in selected]
    print(sum('curl' in r['ops'][i] for r,i in check))
    for k in labels:
        matches={(r['n'],r['batch']):r for r in records if r['k']==k}
        def shift(r,i):return matches[r['n'],r['batch']]['delta'][i]
        old=np.array([shift(*sample[j]) for j in flags])
        new=np.array([shift(*v) for v in check])
        # Compare to ten other nearest classifier scores in the same batch.
        control=[np.mean([shift(r,j) for j in np.argsort(abs(np.array(r['score'])-r['score'][i])) if j+128*r['batch'] not in selected][:10]) for r,i in check]
        metrics[k]=[avg(k,recent,'curl'),avg(k,[6000],'curl'),avg(k,recent,'top'),avg(k,recent,'q'),old.mean(),new.mean(),(new-control).mean(),sum(new<0)]
        print(k,np.round(metrics[k],3))
    html="""<!doctype html><meta charset=utf-8><title>Spatial DPP replay</title>
<style>body{max-width:1160px;margin:28px auto;padding:14px;background:#faf9f4;color:#173933;font:16px/1.5 system-ui}h1,h2{font:34px Georgia}h2{font-size:25px}table{width:100%;border-collapse:collapse;background:white}td,th{padding:7px;border:1px solid #eee;text-align:right}td:first-child,th:first-child{text-align:left}th,tr.active{background:#dceee6}section{display:grid;grid-template-columns:repeat(auto-fit,minmax(140px,1fr));gap:9px}img{width:100%;display:block}a{color:inherit;font-size:14px}p{max-width:880px}select{font:inherit;padding:5px}tr{cursor:pointer}</style>
<a href="../kernel-replay-v1/">Earlier kernel tests</a> · <a href="../continuous9-trends.html?step=6000">Step 6,000 trends</a>
<h1>Does spatial pooling discourage swirls?</h1>
<p>Each row combines live DINO with a second kernel at equal weights. Block numbers refer to DINOv2. Curl gap is mean training advantage with curl minus without. The first gap, top 20 curl share and mean classifier score among those top 20 use 16 batches from steps 5,000–5,750. Step 6,000 adds four batches.</p>
<p>Rank changes compare against live training within each batch. Positive means promoted. The original nine examples came from high-scoring draws. I flagged 21 additional swirl-like images across all 512 step 6,000 draws before examining their graphs and rank changes. Matched Δ subtracts the mean shift for ten other unflagged draws closest in classifier score per example.</p>
<table><thead><tr><th>Added kernel</th><th>Curl gap</th><th>Gap at 6k</th><th>Top 20 curl</th><th>Score</th><th>Original 9 Δ</th><th>6k · 21 Δ</th><th>Matched Δ</th><th>Demoted</th></tr></thead><tbody>"""
    for k,name in labels.items():
        html+=f'<tr id="row-{k}" onclick="show(this.id.slice(4))"><td>{name}</td>'+''.join(f'<td>{v:{fmt}}</td>' for v,fmt in zip(metrics[k],['+.3f','+.3f','.1%','.1%','+.1f','+.1f','+.1f','d']))+'</tr>'
    html+='''</tbody></table><p>Global averages all patch features. Grids average within cells. Local compares patch features at offsets of 1, 2 and 4 patches in four directions. Pairwise compares every pair of cells on an 8×8 grid. RGB control changes only the feature center.</p>
<h2>Browse rank changes</h2><select onchange="show(this.value)">'''+''.join(f'<option value="{k}">{v}</option>' for k,v in labels.items())+'</select>'
    for k in labels:
        matches={(r['n'],r['batch']):r for r in records if r['k']==k}
        def tile(r,i):
            path=r['paths'][i]
            file=out/('-'.join(path.parts[1:]))
            if not file.exists():file.write_bytes(path.read_bytes())
            return f'<a href="{file.name}"><img loading="lazy" src="{file.name}">{shift(r,i):+d} · {"curl" if "curl" in r["ops"][i] else "no curl"}</a>'
        ranked=sorted([(r,i) for r in latest for i in range(len(r['paths']))],key=lambda pair:shift(*pair))
        html+=f'<article hidden id="{k}">'
        for title,items in [('Step 6,000 visual check',check),('Original nine',[sample[j] for j in flags]),('Biggest rises at 6,000',ranked[::-1][:14]),('Biggest drops at 6,000',ranked[:14])]:
            html+=f'<h2>{title}</h2><section>'+''.join(tile(*pair) for pair in items)+'</section>'
        html+='</article>'
    html+='''<script>function show(k){document.querySelector('select').value=k;document.querySelectorAll('article').forEach(a=>a.hidden=a.id!==k);document.querySelectorAll('tbody tr').forEach(r=>r.classList.toggle('active',r.id==='row-'+k))}show("early")</script>'''
    (out/'index.html').write_text(html)
