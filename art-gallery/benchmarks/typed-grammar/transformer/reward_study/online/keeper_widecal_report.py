from keeper_survey import np,out,s,y,shift
from keeper_correction import publish,val,te,blind,table,hits,cost,at
from scipy.special import expit
from keeper_five_curve import paired
out=out.parent/'keeper-penheads'
q=np.load(out.parent/'keeper-within/scores.npz')
np.testing.assert_array_equal(q['ev'],np.r_[val,te,blind])
b=s.astype(float).copy()
b[q['ev']]+=q['twelve']-q['plain']
a=np.load(out/'scores.npz')
assert np.isfinite(a['d']).all() and not a['d'][:,0].any()
assert abs(a['e']).max()<.1
prior=np.load(out.parent/'keeper-headcut/scores.npz')
np.testing.assert_allclose(a['d'][:,1],prior['d'][:,10],atol=.001)
models={'Original':s}
rows=[]
out=out.parent/'keeper-tipsgain'
out.mkdir(exist_ok=True)
t=np.load(out/'scores.npz')
np.testing.assert_array_equal(t['settings'],[1,.75,.5,.25,0])
assert np.isfinite(t['d']).all() and abs(t['e']).max()<.1
np.testing.assert_allclose(t['d'][:,-1],np.load(out.parent/'keeper-tipscut/scores.npz')['d'][:,6],atol=.001)
from keeper_survey import labs
out=out.parent/'keeper-widecal'
out.mkdir(exist_ok=True)
fam=np.concatenate([labs[3]['oldfam']]+[l['fam'] for l in labs[1:]])[val]
groups,gi=np.unique(fam,return_inverse=True)
rng=np.random.default_rng(837)
parts=[]
for _ in range(100):
    side=rng.permutation(len(groups))[gi]%2
    parts.extend([val[side==j] for j in [0,1]])
base=b+a['d'][:,np.flatnonzero((a['settings']==[7,9]).all(1)).item()]
anchor=base+t['d'][:,-1]
r=base+t['d'][:,2]
def offsets(i):
    scale=(~y[i]).sum()/(~y[val]).sum()
    x,z=[np.sort(v[i[~y[i]]])[::-1].astype(float) for v in [s,anchor]]
    k=round(45*scale)
    ans=[-z[k-1:k+1].mean()]
    for w in [0,10,20,35]:
        sl=slice(round((45-w)*scale)-1,round((45+w)*scale)+1)
        ans.append((x[sl]-z[sl]).mean())
    return ans
labels=['Single','Paired','35–55','25–65','10–80']
for label,sh,off in zip(labels,np.array([offsets(i) for i in parts]).T,offsets(val)):
    models[label]=r+off
    u=[]
    for delta in sh:
        z=r+delta
        fp=cost(z,blind)
        u.append([hits(z,blind),fp,hits(z,blind)-at(s,blind,fp),hits(z,te),cost(z,te)])
    u=np.array(u)
    def span(x):return ' / '.join(str(round(v)) for v in np.percentile(x,[5,50,95]))
    rows.append([label,f'{off:.4f}',f'{sh.std():.4f}',*map(span,u.T),sum((u[:,0]>169)&(u[:,1]<=187))])
print(rows)
z=models['25–65']
publish(out,models,z-s,"""<h1>Calibration across a range of thresholds</h1>
<p>Paired retained 185 blind hits with three fewer false positives. Wider windows reduced offset variation but also reduced coverage. The 25–65 review shows recovered cloud forms, lost radial compositions and new repetitive floral false positives.</p><p>Use the full TIPS head 5 removal to estimate an offset and apply it to half strength with SigLIP 7/9 removed and the 12-group correction. Single targets 45 false positives. Paired matches the original rejection-score boundary at that rank. Wider windows average the original minus edited logits at corresponding ranks among rejected images, scaling ranks to subset size.</p>
<p>Repeat the same 100 family splits as the previous study. SD measures offset variation across 200 overlapping halves. Counts show 5th, median and 95th percentiles. Δ is extra blind hits over the original at each observed cost. Wins require more than 169 blind hits with at most 187 false positives.</p>"""+table(['Ranks','Full offset','SD','Blind','FP','Δ','Survey','FP','Wins'],rows)+"""<h2>Full selection offsets</h2><p>The primary comparison uses ranks 25–65. The original head saw selection images. Reused reviews informed model choice. Equal FP and bias-only comparisons are retrospective. Hard hits started below 26.9%.</p>""")
