"""Pairwise feature corrections on the archived benchmark."""
from keeper_survey import np,out,s,y,shift
from keeper_correction import publish,val,te,blind,table,hits,cost,at
out=out.parent/'keeper-pairrank'
a=dict(np.load(out/'scores.npz'))
ev=a.pop('ev')
prev=np.load(out.parent/'keeper-within/scores.npz')
np.testing.assert_array_equal(ev,np.r_[val,te,blind])
np.testing.assert_array_equal(ev,prev['ev'])
def transfer(d):
    z=s.astype(float).copy()
    z[ev]+=d
    return z
names={'boundary':'Near pairs','hard':'Hard pairs','broad':'All keepers','random':'Random passes','large':'Less restraint','point':'Pointwise'}
base=prev['twelve']-prev['plain']
raw={'12 groups':transfer(base),**{label:transfer(a[k]) for k,label in names.items()},'12 + near':transfer(base+a['boundary'])}
models={'Original':s}
rows=[]
for label,z in raw.items():
    offset=shift(z,val,45)
    models[label]=z+offset
    rows.append([label,f'{offset:+.3f}',*[v for i in [blind,te] for v in (hits(z,i),cost(z,i),at(z,i,cost(s,i)),hits(z,i[s[i]<-1]))]])
print('unadjusted',rows)
z=models['Near pairs']
for title,i in [('Blind',blind),('Survey',te)]:
    print(title,'confident dropped',sum(y[i]&(s[i]>=1)&(z[i]<0)))
publish(out,models,z-s,"""<small>KEEPER STUDY &nbsp; / &nbsp; <a href="keeper-within.html">12-GROUP CHALLENGER</a></small>
<h1>Ranking missed keepers above passes</h1>
<p><b>Near pairs recovered 10 blind keepers and lost 14.</b> At the original cost, the 12-group challenger found 179 keepers, the original found 169, and Near pairs found 163. The largest losses include strongly organized radial patterns. Diffuse textures appear in both recoveries and new false positives.</p><p>Each training image was scored with its artwork family held out. Near pairs compares 641 missed keepers within one logit of the threshold against the top 512 passes. The logistic ranking loss trains a linear correction on TIPS and SigLIP features, penalizing large changes to the original scores. Hard pairs uses the 818 lower-scoring keepers, All keepers uses all 2,091. Random passes replaces the high-scoring negatives. Less restraint reduces the change penalty fivefold. Pointwise uses binary cross-entropy on the same near examples. The combined row adds the near correction to the previous 12-group challenger.</p>
<h2>Without an additional bias shift</h2>
<p>Equal FP compares at 187 blind and 45 survey false positives. Hard hits count keepers originally below 26.9%. The shift column gives the offset used in the following tables.</p>"""+table(['Model','Shift','Blind hits','FP','Equal FP','Hard','Survey hits','FP','Equal FP','Hard'],rows)+"""
<h2>At 50% with frozen offsets</h2>
<p>Each adjusted score uses a fixed intercept chosen for 45 false positives on the 3,596 selection images. The original head already saw these examples. Bias only gives original hits at the observed false-positive count. Equal FP compares each model at original cost. Both comparisons use evaluation labels retrospectively. The primary model is Near pairs. All reviews have been reused.</p>""")
