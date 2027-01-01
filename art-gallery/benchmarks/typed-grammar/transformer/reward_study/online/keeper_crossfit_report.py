"""Local residual voting. Frozen neighbors are strictly training-only."""
from keeper_survey import np,expit,out,y,s,cost,shift,tr
from keeper_correction import publish,val,blind,te,hits
out=out.parent/'keeper-crossfit'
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
from keeper_survey import labs
bank=dict(np.load(out/'scores.npz'))
np.testing.assert_array_equal(ix,bank['train'])
fam=np.concatenate([labs[3]['oldfam']]+[l['fam'] for l in labs[1:]])[ix]
for j in range(5):
    assert not np.intersect1d(fam[bank['fold']==j],fam[bank['fold']!=j]).size
oof=r.copy()
oof[ix]=y[ix]-expit(bank['oof'])
d=scaled(calc(n,oof))
models={'Original':s,'In-sample':s+scaled(calc(n,r)),'Out-of-family':s+d,'Half strength':s+d*.5,'Reverse':s-d,'Learned neighbors':s+scaled(calc(a['local_nn'],oof))}
low=s<-1
v=val[low[val]]
for name,delta in [('Score only',0.),('Out-of-family',d)]:
    z=s+delta
    models['Hard · '+name]=np.where(low,np.maximum(s,z+shift(z,v,15)),s)
print('Residuals',np.std(r[ix]),np.std(oof[ix]))
publish(out,models,d,f"""<small>KEEPER STUDY &nbsp; / &nbsp; <a href="keeper-neighbor.html">IN-SAMPLE NEIGHBORS</a></small>
<h1>Errors on unseen artwork families</h1>
<p><b>No net gain.</b> Twelve blind keepers crossed upward and twelve downward. The recovered images included faceted planes and diffuse textures, while several sharply defined radial designs were lost.</p><p>We split 18,129 training images by artwork family into five folds. Each regularized logistic classifier learned from four folds and scored the fifth. The standard deviation of vote minus sigmoid score changed from {np.std(r[ix]):.3f} to {np.std(oof[ix]):.3f}. These folds also use fewer examples than the original head, so the comparison includes training size effects.</p>
<p>Average the errors of the ten nearest frozen neighbors, center on the training mean, scale to 0.25 logits on the selection split and cap at ±0.6. Learned neighbors use local contrast. Hard rows allow 15 extra false positives on selection examples originally below 26.9%. Bias only indicates original hits at the row’s FP count. Equal FP gives hits at the original FP count. These are retrospective comparisons on reused reviews.</p>""")
