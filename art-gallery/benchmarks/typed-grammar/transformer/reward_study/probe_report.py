from probes import *
data=read(d/'probe.json')
scores=dict(np.load(d/'probe_scores.npz'))
def key(r):return r['model'].replace(' ','-')+'-'+str(r['reg'])
def select(rows):return min(rows,key=lambda r:r['loss'])
baseline=data[1]
assert key(baseline)=='SigLIP2-pool-1.0'
selected=[select([r for r in data if r['model'].split()[0]==k]) for k in ['SigLIP2','TIPS','TIPSv2','DINOv2','Art']]
x=np.load(d/'SigLIP2.npy').astype(float)
h=norm(np.hstack([norm(x[:,0]),norm(x[:,1])]))
x=norm(np.hstack([h,norm(np.load(d/'TIPS.npy')[:,2].astype(float))]))
for reg in [.1,1.,10.]:
    r,w,y=run(x,'SigLIP2+TIPS combined',reg)
    data.append(r)
    scores[key(r)]=y
    np.save(d/(key(r)+'.npy'),w)
selected.append(select(data[-3:]))
selected.insert(0,baseline)
assert all(len(scores[key(r)])==len(labels) for r in selected)
(d/'blind6.json').write_text(json.dumps({key(r):dict(zip(labels[len(X):],scores[key(r)][len(X):])) for r in selected}))
def perf(r):return metrics(sum(evals,[]),scores[key(r)])[:,0]
z=rng.integers(35,size=(20000,35))
def interval(r):
    a=(perf(r)-perf(selected[1]))[z].mean(1)
    return ' to '.join(f'{v*100:+.1f}' for v in np.percentile(a,[2.5,97.5]))
for r in selected:print(key(r),r['pairs'],round(r['cv'],3),interval(r))
def table(head,rows):
    return '<div><table><tr>'+''.join('<th>'+s for s in head.split('|'))+''.join('<tr>'+''.join('<td>'+str(x) for x in row) for row in rows)+'</table></div>'
def pc(x):return f'{100*x:.1f}%'
def tab(rows):
    return table('Features|λ|CV loss|CV accuracy|Earlier / 80|Study 05 / 95|Overall|Best / 35|Rejection AUC',[[r['model'].replace('Art ','ArtiCLIP '),r['reg'],round(r['loss'],3),pc(r['cv']),*r['pairs'],pc(sum(r['pairs'])/175),r['best'],round(r['auc'],3)] for r in rows])
s="""<!doctype html><meta charset=utf-8><meta name=viewport content="width=device-width,initial-scale=1"><title>Image encoder comparison</title>
<style>body{background:#1a1b1d;color:#eeeae4;max-width:1100px;margin:4vw auto;padding:0 16px;font:16px/1.55 system-ui}a{color:#91dfd0}h1,h2{font:42px Georgia}h2{font-size:29px;margin-top:40px}p{color:#cbcacf;max-width:820px}div{overflow:auto}table{width:100%;text-align:right;white-space:nowrap;border-collapse:collapse;font-size:14px;font-variant-numeric:tabular-nums}td,th{padding:8px;border-bottom:1px solid #444}td:first-child,th:first-child{text-align:left}section{display:grid;grid-template-columns:repeat(4,1fr);gap:5px;text-align:center;font-size:14px}img{width:100%;display:block}small{display:block;color:#abc}b{color:#93e1ce}summary{cursor:pointer}</style>
<a href="preferences.html?study=6">Study 06 voting</a> · <a href="learning.html">Learning curves</a> · <a href="/">Gallery</a>
<h1>Which image features predict your choices?</h1>
<p>122 training groups · 35 ranked test groups · 20 rejected test groups. Study 06 votes are excluded. Each row uses a frozen image encoder and a new linear head trained on the same 610 preferences.</p>
<p>The first row reproduces the existing reward. For each encoder, we chose pooling and penalty λ by minimum pairwise log loss across three repetitions of five-fold cross-validation (CV) on training groups. The final row is exploratory, combining the two leading feature sets after seeing the first results.</p>"""
s+=tab(selected)
s+='<p>Rejection AUC measures how often the highest score in a ranked group beats the highest in a rejected group. This is a separate question from getting the order within a group right.</p><h2>How certain is the difference?</h2>'
s+=table('Model|Difference vs tuned SigLIP 2 (pp)|95% paired group bootstrap',[[r['model'],round(100*(perf(r)-perf(selected[1])).mean(),1),interval(r)] for r in selected if r!=selected[1]])
s+='<p>20,000 resamples of 35 groups, keeping the five related comparisons together. Intervals reflect test sampling only. Study 05 deliberately included disagreements among previous models.</p><details><summary>All feature and penalty combinations</summary>'+tab(data)+'</details>'
s+='<p>Full square images. SigLIP 2 base, DINOv2 base and ArtiCLIP use 224 px, <a href="https://github.com/google-deepmind/tips">TIPS and TIPSv2 B/14</a> use 448 px. CLS is a learned summary token. Patch averages local features. Combined concatenates independently normalized features then normalizes again. ArtiCLIP uses its visual features before the original scoring head.</p>'
s+='<h2>Where SigLIP 2 and TIPS disagree</h2><p>All held-out cases where the two tuned heads picked different favorites. Captions show predicted ranks, with 1 as favorite.</p>'
count=0
for i,g in enumerate(sum(evals,[])):
    a,b=[(-scores[key(r)][indices([g])[0]]).argsort().argsort()+1 for r in selected[1:3]]
    if a.argmin()==b.argmin():continue
    count+=1
    s+=f'<h3>Test set {i+1}</h3><section>'
    for j,k in enumerate(g['images']):
        label='<b>Your favorite</b>' if k==g['best'] else 'Your last' if k==g['worst'] else 'Middle'
        s+=f'<span><img src="{k}.webp" alt="Artwork {j+1}">{label}<small>SigLIP {a[j]} · TIPS {b[j]}</small></span>'
    s+='</section>'
print('disagreements',count)
(root/'encoders.html').write_text(s)
