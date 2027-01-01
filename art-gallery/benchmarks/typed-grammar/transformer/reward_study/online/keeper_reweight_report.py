"""Fixed linear-head weight transfers and standalone refits."""
from keeper_survey import np,out,s,y,shift
from keeper_correction import publish,val,te,blind,table,hits,cost,at
out=out.parent/'keeper-reweight'
a=dict(np.load(out/'scores.npz'))
ev=a.pop('ev')
np.testing.assert_array_equal(ev,np.r_[val,te,blind])
def extend(u):
    z=np.zeros_like(s,dtype=float)
    z[ev]=u
    return z
names={'hard2':'Double hard','hard4':'Quadruple hard','soft':'Smooth','uniform':'Uniform','random':'Random'}
d={k:extend(a[k]-a['plain']) for k in names}
models={'Original':s,**{label:s+d[k] for k,label in names.items()}}
rows=[]
for k in ['plain',*names]:
    z=extend(a[k])
    row=[names.get(k,'Plain')]
    for i in [blind,te]:
        row.extend([hits(z,i),cost(z,i),at(z,i,cost(s,i)),hits(z,i[s[i]<-1])])
    rows.append(row)
print('standalone',rows)
for k in ['hard2','hard4','uniform']:
    z=s+d[k]
    models[names[k]+' · 45']=z+shift(z,val,45)
publish(out,models,d['hard2'],"""<small>KEEPER STUDY &nbsp; / &nbsp; <a href="keeper-crossfit.html">FAMILY FOLDS</a></small>
<h1>More weight for difficult keepers</h1>
<p><b>Doubling the weight of 818 difficult training keepers recovered 25 blind keepers and lost two.</b> The gain shrank to one hit at the original false-positive count. Recovered images include a small isolated focal point and a sharply outlined multicolor composition. Both lost images have dense, flowing contours. Several soft, low-contrast images became false positives.</p><p>Each linear fit uses 18,129 construction images. Hard means the keeper scored below 26.9% when its artwork family was held out. Smooth uses 1 + 3 × the predicted probability of a pass for every keeper. Uniform distributes the double-hard extra weight across all keepers. Random doubles the same number of randomly chosen keepers. Pass weights stay fixed.</p>
<h2>Standalone fits</h2><p>Hits count human keepers scoring at least 50%. Equal compares each ranking at the original cost of 187 blind or 45 survey false positives. Hard hits use the original classifier’s 26.9% boundary on evaluation images.</p>"""+table(['Fit','Blind hits','FP','Equal','Hard','Survey hits','FP','Equal','Hard'],rows)+"""
<h2>Weight changes applied to the original</h2>
<p>Subtract the plain linear fit from each weighted fit and add the full change, including intercept, to the original. Rows marked 45 choose an additional intercept on 3,596 selection examples to allow 45 false positives. The original head saw these selection examples. Bias only gives original hits at each row’s FP count, and equal FP gives hits at the original cost. These comparisons are retrospective on reused reviews. The primary correction is Double hard.</p>""")
