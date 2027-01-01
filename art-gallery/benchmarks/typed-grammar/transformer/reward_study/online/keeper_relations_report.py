"""Long-range pair statistics, three seeds per condition."""
from keeper_survey import np,out,s,shift,cost
from keeper_correction import publish,blind,val,te
out=out.parent/'keeper-relations'
a=dict(np.load(out/'scores.npz'))
ev=a['ev']
np.testing.assert_array_equal(ev,np.r_[val,te,blind])
np.testing.assert_allclose(a['s'],s[ev],atol=.0003)
def delta(k):
    v=np.zeros(len(s))
    v[ev]=a[k].mean(0)
    return v
d=delta('intact')
control=delta('shuffled')
models={'Original':s,'Relations':s+d,'Shuffled':s+control,'Difference':s+d-control}
for n in (45,90):
    for name in ('Original','Relations','Shuffled'):
        z=models[name]
        models[f'{name} · {n}']=z+shift(z,val,n)
publish(out,models,d,"""<small>KEEPER STUDY &nbsp; / &nbsp; <a href="keeper-layout.html">LOCAL CORRECTION</a></small>
<h1>Long-range patch relationships</h1>
<p><b>Long-range comparisons lost four blind keepers overall.</b> At the original false-positive count, the shuffled control found nine more keepers than intact relationships. Among the largest changes, several repeating textures rose above threshold while a radial burst and a simple luminous curve fell below it.</p><p>Relations adds a learned correction to the original logit. We compare pairs of SigLIP patches across mirror axes, rotations and five distances along four directions. Other features measure distant matches and similarity between halves or between the center and periphery. The shuffled control uses independent random permutations per image, fixed across epochs. Difference subtracts the control correction from Relations.</p>
<p>Each condition averages three residual networks trained for 120 full-batch steps on 18,129 images. Numbered rows set an intercept for 45 or 90 false positives on 3,596 selection images. The original head saw those images. Bias only gives original hits at the row’s observed FP count. Equal FP gives hits at the original FP count. Both are retrospective. Hard hits started below 26.9%. These archived evaluations have been reused.</p>""")
