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
out=out.parent/'keeper-quantile'
out.mkdir(exist_ok=True)
for h in [7,4,-1]:
    z=b+a['d'][:,np.flatnonzero((a['settings']==[h,9]).all(1))[0]]
    name=f'{h if h>=0 else "–"} / 9'
    models[name+' Fixed']=z+shift(z,val,45)
    for mode in ['Rank','Moments','Rank 100','Prior']:
        r=z.copy()
        for i in (val,te,blind[:1500],blind[1500:]):
            ref=blind[:1500] if np.array_equal(i,blind[1500:]) else val
            if mode=='Prior':
                order=np.argsort(z[ref])
                r[i]=np.interp(z[i],z[ref][order],np.sort(s[ref]))
            elif mode=='Moments':
                r[i]=(z[i]-z[i].mean())*s[i].std()/z[i].std()+s[i].mean()
            else:
                for j in np.array_split(i,round(len(i)/100) if mode=='Rank 100' else 1):
                    r[j[np.argsort(z[j])]]=np.sort(s[j])
                    assert sum(r[j]>=0)==sum(s[j]>=0)
        models[name+' '+mode]=r
z=models['7 / 9 Rank']
for i in (blind[:1500],blind[1500:],te):
    win=int(sum(y[i]&(z[i]>=0)&(s[i]<0)))
    loss=int(sum(y[i]&(z[i]<0)&(s[i]>=0)))
    rows.append([len(i),win,loss,win-loss])
publish(out,models,z-s,"""<h1>Matching the original score distribution</h1>
<p>4 / 9 Rank gained seven early and five late blind keepers but lost three survey hits. The primary 7 / 9 review shows a recovered cloudlike form and angular lattice, a lost magenta swirl, and several newly admitted repetitive floral textures.</p><p>Rank assigns the original sorted logits to the edited ranking separately in each unlabeled 1,500-image batch and each survey split. This preserves the exact number of positive calls. Rank 100 uses consecutive chunks of roughly 100. Moments matches mean and variance. Prior learns the quantile mapping on selection images for the first batch and survey, then on the first batch for the second. Fixed targets 45 selection false positives.</p>
<p>All edits use 12 groups and remove the listed heads from blocks 11 and 12. The primary comparison is 7 / 9 Rank. Batch methods require the original model and can change a decision when batch membership changes. Matching does not establish probability calibration. Heads were chosen on reused reviews. Equal FP and bias-only comparisons are retrospective. Hard hits started below 26.9%.</p>
<h2>Primary changes in early, late and survey order</h2>"""+table(['Images','Gained','Lost','Net'],rows))
print(rows)
