from keeper_survey import np,out,s,y,shift
from keeper_correction import publish,val,te,blind,table,hits,cost,at
from scipy.special import expit
from keeper_five_curve import paired
out=out.parent/'keeper-gated'
out.mkdir(exist_ok=True)
a=np.load(out.parent/'keeper-matchpair/scores.npz')
p=np.load(out.parent/'keeper-within/scores.npz')
ev=a['ev']
np.testing.assert_array_equal(ev,np.r_[val,te,blind])
np.testing.assert_array_equal(ev,p['ev'])
d=p['twelve']-p['plain']
g=p['group'][ev]
def center(v):
    return v-np.array([np.median(v[:len(val)][g[:len(val)]==j]) for j in np.unique(g)])[g]
m=center(a['matched'])
h=center(a['hard'])
gate=expit((-s[ev]-.5)*4)
models={'Original':s}
for label,delta in {'12 groups':d,'Combined':d+a['matched'],'Centered':d+m,
                    'Gated':d+(1-gate)*m+gate*h,'Reverse':d+gate*m+(1-gate)*h,
                    'Double gated':d+2*((1-gate)*m+gate*h),
                    'Hard only':d+h}.items():
    z=s.astype(float).copy()
    z[ev]+=delta
    models[label]=z+shift(z,val,45)
z=models['Gated']
ci=[paired(dict(Original=models['12 groups'],Specialists=z),y,i,cost(s,i)) for i in [blind,te]]
print(ci)
publish(out,models,z-s,f"""<h1>Routing by original confidence</h1>
<p>Blind draw 1750–3620 #617 was the only hard keeper recovered (25.2% to 50.5%). Several new false positives repeat small radial motifs, while lost keepers include a turquoise colour wash and a sharply faceted spiral. The gate did not reliably improve coverage at equal cost.</p><p>On top of the 12-group correction, interpolate between two <a href="keeper-matchpair.html">pairwise corrections</a>. Subtract each correction’s selection median per group first. The hard-miss weight is sigmoid(−4 × (original logit + 0.5)), reaching half at 37.8% original probability. Reverse swaps the two experts. Double gated doubles the added correction. Centered uses the near-miss expert alone. Combined repeats the previous uncentered sum.</p>
<p>Offsets target 45 selection false positives. Equal FP and bias-only comparisons use evaluation labels retrospectively. The original head saw selection data and these evaluation sets have been consulted repeatedly. Paired 95% intervals for gated minus 12 groups at equal cost are {ci[0]} blind and {ci[1]} survey.</p>""")
print([(k,s[k],z[k]) for k in blind if y[k] and s[k]<-1 and z[k]>=0])
