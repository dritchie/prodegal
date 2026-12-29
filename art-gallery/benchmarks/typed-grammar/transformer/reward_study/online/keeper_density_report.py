from pathlib import Path
exec(Path('head_bench_report.py').read_text().split('models={}')[0])
offset=len(test)+len(rows)
arms=["1750","3620","Single","Triple"]
def ap(y,s):
 z=y[np.argsort(-s)]
 return (z*z.cumsum()/np.arange(1,len(z)+1)).sum()/z.sum()
def evaluate(s):
 result=[ap(test,s[:len(test)]),ap(test[target<12088],s[:len(test)][target<12088])]
 per=[]
 for a in arms:
    ix=np.flatnonzero(arm==a)
    order=ix[np.argsort(-s[offset:][ix])]
    top=order[:50]
    per.append([ap(y[ix],s[offset:][ix]),weights(750,64)@y[order],eff(len(rows)+top),y[top].mean()])
 return [*result,*np.mean(per,axis=0)]
z=np.load(d/'density.npz')
table={k:evaluate(v) for k,v in [('current',scores['base']),*z.items()]}
with (out/'density.csv').open('w') as f:
 w=csv.writer(f);w.writerow(['model','holdout_AP','random_AP','blind_AP','best64','effective_top50','top50_keeper_rate'])
 for k,v in table.items():
    w.writerow([k,*v])
    if k.startswith(('current','joint','dino')):print(k,np.round(v,3))
for prefix in ['tips','siglip']:
 for ratio in [False,True]:
    k=max([k for k in z.files if k.startswith(prefix) and ('ratio' in k)==ratio],key=lambda k:table[k][0])
    print(k,np.round(table[k],3))
import subprocess
paths=[]
for k in ['current','joint_kde50','tips_kde200','dino_kde10','siglip_ratio50']:
 s=scores['base'] if k=='current' else z[k]
 ix=np.argsort(-s[-1500:])[:8]+1500
 paths.extend(str(root/images[i]) for i in ix)
 print(k,'recent top 8',sum(y[ix]))
subprocess.run(['montage',*paths,'-tile','8x','-geometry','94x94+1+1','/tmp/keeper-density.jpg'],check=True,stderr=subprocess.DEVNULL)
