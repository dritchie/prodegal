"""Local residual voting. Frozen neighbors are strictly training-only."""
from keeper_survey import np,expit,out,y,s,cost,shift,tr
from keeper_correction import publish,val,blind,te,hits
out=out.parent/'keeper-neighbor'
out.mkdir(exist_ok=True)
a=dict(np.load(out.parent/'keeper-embedding/scores.npz'))
ev=a['ev']
np.testing.assert_array_equal(ev,np.r_[val,te,blind])
ix=np.setdiff1d(tr,val)
r=y.astype(float)-expit(s)
def calc(nn,votes):
    assert np.isin(nn,ix).all()
    return votes[nn].mean(1)-votes[ix].mean()
def scaled(x):
    d=np.zeros_like(s,dtype=float)
    d[ev]=x
    return np.clip(.25*d/d[val].std(),-.6,.6)
n=a['frozen']
residual=calc(n,r)
d=scaled(residual)
rng=np.random.default_rng(1931)
models={'Original':s,'Local residual':s+d,'Votes only':s+scaled(calc(n,y)),'Random neighbors':s+scaled(calc(rng.choice(ix,n.shape),r)),'Learned neighbors':s+scaled(calc(a['local_nn'],r))}
narrow=calc(n[:,:3],r)
models['Closest three']=s+scaled(narrow)
# One-sided hard rescue: select among lower scoring images via local lift over the original.
low=s<-1
v=val[low[val]]
def rescue(delta):
    score=s+delta
    cut=shift(score,v,15)
    return np.where(low,np.maximum(s,score+cut),s)
models['Hard · score only']=rescue(0.)
models['Hard · residual']=rescue(d)
models['Hard · stronger']=rescue(3*d)
rows=[]
for title,i in [('Blind',blind),('Survey',te),('Selection',val)]:
    h=i[low[i]]
    for key in ['Hard · score only','Hard · residual','Hard · stronger']:
        z=models[key]
        rows.append([title,key,hits(z,h),cost(z,h)])
print(rows)
from keeper_correction import table
publish(out,models,d,"""<small>KEEPER STUDY &nbsp; / &nbsp; <a href="keeper-embedding.html">NEIGHBOR BANKS</a></small>
<h1>Do nearby votes reveal misses?</h1>
<p><b>Local errors did not generalize.</b> Twelve blind keepers crossed upward but fifteen were lost. Several faceted patterns appeared among both recoveries and false positives. A radial fine-line composition and a subtle triangular gradient were among the lost keepers.</p><p>For each query, take ten neighbors from 18,129 training examples and average their human labels minus original sigmoid scores. Center on the training average, scale to a selection standard deviation of 0.25 logits and cap at ±0.6. The original classifier saw these neighbors during fitting, so training residuals may be smaller than errors on fresh images.</p>
<p>Controls use unadjusted votes, random neighbors, three neighbors, or an embedding trained with local contrast. Hard rows only promote original scores below 26.9%, allowing 15 extra selection false positives. Stronger triples the local adjustment before setting the cutoff. The table below shows counts in that subset. Bias only gives total original hits at each row’s FP count, and equal FP gives hits at original cost. Both are retrospective on reused evaluations.</p>"""+table(['Split','Hard rule','Hard hits','Extra FP'],rows))
