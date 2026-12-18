from graph_probe import *
res=read(out/'graph_eval.json')
boot=np.random.default_rng(726).integers(40,size=(20000,40))
def gap(v):
    z=np.array(v['pairs'])-res['TIPS']['pairs']
    return ' to '.join(f'{100*i:+.1f}' for i in np.percentile(z[boot].mean(1),[2.5,97.5]))
def pc(x):return f'{100*x:.1f}%'
def table(head,rows):
    return '<div><table><tr>'+''.join('<th>'+s for s in head.split('|'))+''.join('<tr>'+''.join('<td>'+str(x) for x in row) for row in rows)+'</table></div>'
s="""<!doctype html><meta charset=utf-8><meta name=viewport content="width=device-width,initial-scale=1"><title>Graph features · Epoch 10</title>
<style>body{background:#1a1b1d;color:#eeeae4;max-width:1050px;margin:4vw auto;padding:0 16px;font:16px/1.55 system-ui}a{color:#91dfd0}h1,h2{font:42px Georgia}h2{font-size:29px;margin-top:40px}p{color:#cbcacf;max-width:820px}div{overflow:auto}table{width:100%;text-align:right;white-space:nowrap;border-collapse:collapse;font-size:14px;font-variant-numeric:tabular-nums}td,th{padding:8px;border-bottom:1px solid #444}td:first-child,th:first-child{text-align:left}section{display:grid;grid-template-columns:repeat(4,1fr);gap:6px;text-align:center;font-size:14px}img{width:100%;display:block}small{display:block;color:#abc}b{color:#93e1ce}</style>
<a href="tips-selection/">TIPS selection</a> · <a href="preferences.html?study=7">Study 07</a> · <a href="/">Gallery</a>
<h1>What does the graph add?</h1>
<p>All 940 distinct images from Studies 05 and 06 were linked to their generated token sequences. We fit each linear Bradley–Terry head on the same 78 rankings. The test contains 40 ranked groups (200 preferences) and 32 rejected groups. Earlier studies are excluded to keep inputs comparable.</p>
<p>The final layer’s last position looked strongest in training folds but hurt on held-out rankings. Averaging operation positions in layer 4 added two correct comparisons, matching a single log node count. No clear advantage over TIPS alone emerged.</p>
<h2>Image and graph together</h2>"""
for combo in [True,False]:
    if not combo:s+='<h2>Graph alone</h2>'
    rows=[]
    for k,v in res.items():
        if k!='TIPS' and k.startswith('TIPS + ')!=combo:continue
        a,b,c,best,worst=v['held']
        label=k.replace('Length','Log node count')
        rows.append([label,pc(v['share']),round(v['loss'],3),pc(v['cv']),pc(a),best,worst,round(b,3),gap(v) if k!='TIPS' else '—'])
    s+=table('Features|Graph share|CV loss|CV rank|Test rank|Best / 40|Last / 40|AUC|95% vs TIPS (pp)',rows)
s+="""<h2>How the vectors were built</h2>
<p>Each transformer position gives 384 values. Mean pools non-special tokens, nodes averages only operation tokens, and last takes the position before EOS. Layer 4 activations use layer normalization, layer 8 uses the trained final normalization. Inputs are the sampled sequences before dead-code elimination. The model can therefore pick up unused code and checkpoint-specific patterns. Each operation token sees its causal prefix, without later parameters. Operations is a normalized histogram of node types.</p>
<p>Each feature block is scaled by its typical within-group pair distance on the training fold. Graph share gives the fraction of average squared difference assigned to graphs before fitting the head. Three rounds of five-fold cross-validation (CV) choose share and regularization via log loss. AUC compares the maximum score in ranked and rejected sets. Intervals resample 40 test groups, not 200 independent pairs. Multiple comparisons make small improvements exploratory.</p>"""
(root/'graph-probes.html').write_text(s)
for k in ['TIPS + Layer 4 · nodes','TIPS + Layer 8 · last','TIPS + Length']:print(k,gap(res[k]))
# Show held-out changes in favorites for the best training-fold combination.
g=np.load(out/'graphs.npz')
h=g['x'][ids940,5].astype(float)
head=np.load(out/'graph_heads.npz')
x=norm(np.load(d/'TIPS.npy')[-940:,2].astype(float))
def predict(k):
    r=res[k]
    return np.r_[np.zeros(len(keys)-940),np.hstack([x*np.sqrt(1-r['share']),norm(h)*r['scale']])@head[k]]
pi=np.r_[np.zeros(len(keys)-940),x@head['TIPS'][:768]]
pg=predict('TIPS + Layer 8 · last')
pn=predict('Layer 8 · last')
test=v5(five.test)+te6
for y,k in [(pi,'TIPS'),(pg,'TIPS + Layer 8 · last'),(pn,'Layer 8 · last')]:
    assert np.allclose(metrics(test,y)[:,0],res[k]['pairs'])
s+='<h2>When graph features change the favorite</h2><p>Every test group where the combination with the lowest training-fold loss (layer 8, last position) changes the image-only favorite. Rankings use 1 for best. Nodes include dead code.</p>'
n=0
for g in test:
    ix=indices([g])[0]
    a,b,c=[(-y[ix]).argsort().argsort()+1 for y in [pi,pg,pn]]
    if a.argmin()==b.argmin():continue
    n+=1
    s+=f'<h3>Study {g["images"][0][5:7]} · Group {g["group"]}</h3><section>'
    for i,k in enumerate(g['images']):
        row=records[index[mapping[k]]]
        mark='<b>Your best</b>' if k==g['best'] else 'Your last' if k==g['worst'] else 'Middle'
        s+=f'<span><img src="{k}.webp" alt="Artwork {i+1}">{mark}<small>Image {a[i]} · Both {b[i]} · Graph {c[i]}<br>{row["n"]+row["dead"]} nodes</small></span>'
    s+='</section>'
print(n)
(root/'graph-probes.html').write_text(s)
