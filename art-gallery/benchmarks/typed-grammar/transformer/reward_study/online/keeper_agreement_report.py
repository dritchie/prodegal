from keeper_survey import np,out,s,y,shift
from keeper_correction import publish,val,te,blind,table,hits,cost,at
from scipy.special import expit
from keeper_five_curve import paired
out=out.parent/'keeper-agreement'
a=np.load(out/'scores.npz')
np.testing.assert_allclose(a['s'],s,atol=.0003)
p=a['parts'].reshape(-1,5,2)
def standard(v):
    return (v-v[val].mean(0))/v[val].std(0)
v=standard(p)
gap=abs(v[:,:,0]-v[:,:,1]).mean(1)
total=abs(np.diff(standard(p.sum(1)),axis=1).ravel())
depth=v.std(1).mean(1)
q=np.load(out.parent/'keeper-within/scores.npz')
np.testing.assert_array_equal(q['ev'],np.r_[val,te,blind])
b=s.astype(float).copy()
b[q['ev']]+=q['twelve']-q['plain']
models={'Original':s}
for name,r in [('12 groups',b),('Layer agreement',s-.25*standard(gap)),
               ('Layer disagreement',s+.25*standard(gap)),('Encoder agreement',s-.25*standard(total)),
               ('Depth agreement',s-.25*standard(depth)),('Groups + agreement',b-.25*standard(gap)),
               ('Groups + disagreement',b+.25*standard(gap))]:
    models[name]=r+shift(r,val,45)
z=models['Layer agreement']
ci=[paired(dict(Original=s,Specialists=z),y,i,cost(s,i)) for i in [blind,te]]
print(ci)
publish(out,models,z-s,f"""<h1>Do the encoders agree?</h1>
<p>Layer agreement lost nine blind keepers overall. A peach shape on blue was recovered, but the isolated glowing ring fell below threshold and a repetitive diagonal texture crossed as a false positive. Agreement between encoder totals helped the survey at equal cost while losing five blind hits.</p><p>Split the original logit into ten contributions and a bias. Standardize each contribution on selection images. At each of five depths take the absolute difference between TIPS and SigLIP. Layer agreement subtracts 0.25 logits per standard deviation of mean difference. Disagreement flips the sign. Encoder agreement compares standardized encoder totals. Depth agreement penalizes variation across depths within each encoder.</p>
<p>All adjustments target 45 selection false positives. The original head saw selection images. Equal FP and bias-only counts are retrospective on reused reviews. At equal cost the paired 95% intervals for layer agreement versus original are {ci[0]} blind and {ci[1]} survey. Hard hits started below 26.9%.</p>""")
