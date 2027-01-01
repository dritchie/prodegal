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
out=out.parent/'keeper-cutshift'
out.mkdir(exist_ok=True)
def drift(z,i):
    j=i[abs(s[i])<=.5]
    return np.median(s[j]-z[j])
for h in [7,4,-1]:
    z=b+a['d'][:,np.flatnonzero((a['settings']==[h,9]).all(1))[0]]
    name=f'{h if h>=0 else "–"} / 9'
    fp=shift(z,val,45)
    med=drift(z,val)
    k=sum(s[val]>=0)
    t=np.sort(z[val])[::-1]
    quota=-(t[k-1]+t[k])/2
    cross=z.copy()
    for i,j in [(blind[:1500],blind[1500:]),(blind[1500:],blind[:1500]),(te,val),(val,val)]:
        cross[i]+=drift(z,j)
    rows.append([name,*[f'{x:+.4f}' for x in (fp,med,quota,drift(z,blind[:1500]),drift(z,blind[1500:]))]])
    for key,r in [('FP',z+fp),('Median',z+med),('Count',z+quota),('Cross',cross)]:
        models[name+' '+key]=r
z=models['7 / 9 Median']
publish(out,models,z-s,"""<h1>Keeping the original decision boundary</h1>
<p>Selection median adjustment lost 13 blind keepers overall. Lost examples include a turquoise wash and a copper radial composition. New false positives include repeating flowers and a blurred glow. The cross-batch estimate improved blind coverage. Only the later batch uses an earlier reference in chronological order.</p><p>All edits use 12 groups and remove the indicated heads in blocks 11 and 12. FP targets 45 selection false positives. Median cancels the median logit change on selection images within ±0.5 logits of the original cutoff. Count preserves the selection count above threshold. Cross uses the opposite blind batch to estimate median drift without votes, and selection for survey.</p>
<p>The primary edit is 7 / 9 Median. The original head saw selection images and the heads were chosen on reused reviews. Offsets adjust decisions and do not establish calibrated probabilities. Equal FP and bias only are retrospective. Cross uses different offsets across batches, so pooled ranking can change. Hard hits started below 26.9%.</p>"""+table(['Heads','FP','Median','Count','Median early','Median late'],rows))
print(rows)
