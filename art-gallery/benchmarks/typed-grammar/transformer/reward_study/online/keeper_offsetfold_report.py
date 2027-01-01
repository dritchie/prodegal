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
out=out.parent/'keeper-offsetfold'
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
def offsets(r):
    return np.array([shift(r,i,round(45*sum(~y[i])/sum(~y[val]))) for i in parts])
shared=offsets(anchor)
def spread(v):
    return ' / '.join(f'{k:.0f}' for k in np.percentile(v,[5,50,95]))
print(len(groups),np.percentile(shared,[5,50,95]))
for col in [2,1,0,4]:
    r=base+t['d'][:,col]
    for mode,sh in [('Transfer',shared),('Own',offsets(r))]:
        if col==4 and mode=='Own':continue
        key=f'{t["settings"][col]:.0%} {mode}'
        models[key]=r+np.median(sh)
        data=[]
        for off in sh:
            z=r+off
            fp=cost(z,blind)
            data.append([hits(z,blind),fp,hits(z,blind)-at(s,blind,fp),hits(z,blind[s[blind]<-1]),hits(z,te),cost(z,te)])
        u=np.array(data)
        rows.append([key,*map(spread,u.T),sum((u[:,0]>169)&(u[:,1]<=187))])
print(rows)
z=models['50% Transfer']
models['50% Full selection']=base+t['d'][:,2]+shift(anchor,val,45)
publish(out,models,z-s,f"""<h1>Calibration across graph families</h1>
<p>The median transferred offset at half strength recovered 24 and lost eight blind keepers, including a lost faceted spiral. New false positives include repeated flower patterns. Only 63 of 200 individual offsets improved blind hits within the original false-positive budget.</p><p>Split {len(groups)} selection families into two disjoint halves 100 times. Each half targets the full selection false-positive rate (45 divided by selection negatives), rounding to a whole count. Transfer applies the offset from full TIPS head 5 removal. Own recalibrates each strength independently. Percentages indicate retained strength with SigLIP 7/9 removed and 12 groups.</p>
<p>Each cell shows the 5th, 50th and 95th percentiles across 200 overlapping subsets. Δ compares each blind result with the original at its observed FP cost. Wins require more than 169 blind hits at no more than 187 FP. These describe sensitivity to calibration data, not independent replications. The original head saw selection data. Reviews informed edit choice.</p>"""+table(['Retained','Blind hits','FP','Δ','Hard','Survey hits','FP','Wins'],rows)+"""<h2>Median offsets</h2><p>The primary review uses 50% Transfer. Full selection repeats the earlier fixed offset. Equal FP and bias-only comparisons are retrospective. Hard hits started below 26.9%.</p>""")
