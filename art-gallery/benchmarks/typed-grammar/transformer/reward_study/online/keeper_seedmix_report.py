"""Eight independent 12-group partitions. Average all changes without picking a seed."""
from keeper_survey import np,out,s,y,shift
from keeper_correction import publish,val,te,blind,table,hits,cost,at
out=out.parent/'keeper-seedmix'
a=dict(np.load(out/'scores.npz'))
ev=a['ev']
np.testing.assert_array_equal(ev,np.r_[val,te,blind])
def shifted(delta):
    z=s.astype(float).copy()
    z[ev]+=delta
    return z+shift(z,val,45)
def old(study,key):
    b=np.load(out.parent/f'keeper-{study}/scores.npz')
    np.testing.assert_array_equal(b['ev'],ev)
    np.testing.assert_allclose(b['plain'],a['plain'],atol=.0003)
    return shifted(b[key]-b['plain'])
ds=np.stack([a[f'seed{i}']-a['plain'] for i in range(8)])
assert len(np.unique(ds,axis=0))==8
ensemble=shifted(ds.mean(0))
models={'Original':s,'Global':old('redistribute','accepted'),'Previous 12 groups':old('within','twelve'),'Mean changes':ensemble,'Mean examples':shifted(a['meanweight']-a['plain'])}
rows=[]
stack=[]
for j,d in enumerate(ds):
    z=shifted(d)
    stack.append(z)
    row=[j+1]
    for i in [blind,te]:
        row.extend([hits(z,i),cost(z,i),at(z,i,cost(s,i))])
    rows.append(row)
print('seeds',rows)
agree=(np.stack(stack)>=0).sum(0)
counts=[]
for title,i in [('Blind',blind),('Survey',te)]:
    p=i[y[i]]
    counts.append([title,sum((s[p]<0)&(agree[p]==8)),sum((s[p]>=0)&(agree[p]==0)),sum((agree[p]>0)&(agree[p]<8)),sum((agree[p]==8)&(s[p]<-1))])
print('stability',counts)
publish(out,models,ensemble-s,"""<small>KEEPER STUDY &nbsp; / &nbsp; <a href="keeper-within.html">SINGLE PARTITION</a></small>
<h1>Does the cluster gain repeat?</h1>
<p><b>All eight new rankings improved blind coverage at 187 false positives, but all eight lost survey hits at 45.</b> At the frozen 50% cutoff only two exceeded 169 blind keepers. The mean recovered layered textures and lost several clean concentric patterns. A quiet teal gradient fell below threshold. The eight runs share images and labels and are not independent tests of generalization.</p><p>Eight new sets of 12 clusters each used five independent starting points. We retained the tightest partition by cosine similarity in each set. Within each cluster, accepted keepers donated 90% of their training weight to hard misses scored below 26.9% by an out-of-family model. Each cluster retained its total keeper weight.</p>
<p>Mean changes averages all eight changes in fitted weights and intercepts before adding them to the original model. Mean examples averages the sample weights before refitting once. The previous 12 groups are excluded from both averages. Every adjusted model has an offset fixed at 45 selection false positives. The original head saw these selection images.</p>
<h2>Individual runs</h2><p>Equal FP compares rankings at 187 blind or 45 survey false positives. The same historical reviews have been reused.</p>"""+table(['Run','Blind hits','FP','Equal FP','Survey hits','FP','Equal FP'],rows)+"""
<h2>Keeper decisions across runs</h2><p>Unanimous gains and losses compare all eight runs to the original at 50%. Split counts keepers for which runs disagreed.</p>"""+table(['Set','Unanimous gains','Unanimous losses','Split','Unanimous hard gains'],counts)+"""
<h2>Combined models</h2><p>Bias only gives original hits at the row’s FP count. Equal FP uses the original count. Both comparisons are retrospective. Hard hits originally scored below 26.9%. The primary correction is Mean changes.</p>""")
