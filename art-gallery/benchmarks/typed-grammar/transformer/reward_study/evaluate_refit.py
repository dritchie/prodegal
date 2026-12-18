"""Run after refit.py with the same REWARD_WORK and the old scores archive as argv[1]."""
from refit import combined,edges
from compare import *
import sys
old=np.load(sys.argv[1])
x=sig[np.array(indices(combined)).ravel()]
mu=x.mean(0)
scale=np.linalg.norm(x-mu,axis=1).mean()
params=dict(mu=mu,scale=scale)
new={'ArtiCLIP':raw,'SigLIP linear':fitlinear(sig,edges,save=params),
     'SigLIP nonlinear':nonlinear((sig-mu)/scale,edges,save=params),
     'ArtiCLIP LoRA':art['pred0']}
np.savez(work/'heads.npz',**params)
np.savez(work/'scores.npz',**new)
assert np.allclose(raw[:len(old['ArtiCLIP'])],old['ArtiCLIP'],atol=.001)
html="""<!doctype html><meta charset=utf-8><title>Reward model refit</title>
<style>body{background:#202124;color:#faf7ed;font:17px/1.6 system-ui;margin:6vw auto;width:min(92%,850px)}a{color:#9edccd}table{width:100%;text-align:right;border-collapse:collapse}td,th{padding:12px;border-bottom:1px solid #555}td:first-child,th:first-child{text-align:left}</style>
<a href="decisions.html">Study 04 votes</a> · <a href="judges.html">Earlier benchmark</a> · <a href="/">Gallery</a>
<h1>Reward models after Study 04</h1>
<p>62 → 85 training groups. Each column compares the original and updated fits on the same 16 held-out groups from Studies 02 and 03. Raw ArtiCLIP is fixed.</p>
<table><tr><th>Scorer<th>Pairs / 80<th>Best vs worst / 16<th>Favorite / 16<th>Last / 16"""
for name,y in new.items():
    html+=f'<tr><td>{name}'
    for a,b in zip(metrics(test,old[name]).sum(0)*[5,1,1,1],metrics(test,y).sum(0)*[5,1,1,1]):
        html+=f'<td>{a:.0f} → {b:.0f}'
    print(html.split('<tr>')[-1])
(root/'refit.html').write_text(html+"""</table><p>The five comparisons in each group share the same vote. Small changes can come from a single group. Study 04 targeted disagreements and now contributes to training, so it cannot independently evaluate these fits.</p>""")
