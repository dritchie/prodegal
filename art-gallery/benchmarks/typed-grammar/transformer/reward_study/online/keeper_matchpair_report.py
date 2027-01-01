"""Pairwise feature corrections on the archived benchmark."""
from keeper_survey import np,out,s,y,shift
from keeper_correction import publish,val,te,blind,table,hits,cost,at
out=out.parent/'keeper-matchpair'
a=dict(np.load(out/'scores.npz'))
ev=a.pop('ev')
prev=np.load(out.parent/'keeper-within/scores.npz')
np.testing.assert_array_equal(ev,np.r_[val,te,blind])
np.testing.assert_array_equal(ev,prev['ev'])
def transfer(d):
    z=s.astype(float).copy()
    z[ev]+=d
    return z
names={'matched':'Eight nearest','permuted':'Reassigned','hard':'Hard misses','all':'All keepers','top':'High passes','closest':'One nearest'}
print('cosine',[(k,float(a['cos_'+k])) for k in names])
base=prev['twelve']-prev['plain']
raw={'12 groups':transfer(base),**{label:transfer(a[k]) for k,label in names.items()},'12 + matched':transfer(base+a['matched'])}
models={'Original':s}
rows=[]
for label,z in raw.items():
    offset=shift(z,val,45)
    models[label]=z+offset
    rows.append([label,f'{offset:+.3f}',*[v for i in [blind,te] for v in (hits(z,i),cost(z,i),at(z,i,cost(s,i)),hits(z,i[s[i]<-1]))]])
print('unadjusted',rows)
z=models['Eight nearest']
for title,i in [('Blind',blind),('Survey',te)]:
    print(title,'confident dropped',sum(y[i]&(s[i]>=1)&(z[i]<0)))
from keeper_five_curve import paired
ci=[paired(dict(Original=models['Reassigned'],Specialists=z),y,i,cost(s,i)) for i in [blind,te]]
print('paired intervals',ci)
publish(out,models,z-s,f"""<small>KEEPER STUDY &nbsp; / &nbsp; <a href="keeper-pairrank.html">UNMATCHED PAIRS</a></small>
<h1>Ranking visually similar pairs</h1>
<p>Matching raised similarity but gave two fewer blind hits than reassignment at equal cost. Recovered images include soft teal light and rhythmic bands. The new false positives include a harsh green ripple and a dim, low-contrast texture. The empty loss row reflects zero blind keepers lost.</p><p>Each of 641 missed keepers near the cutoff is paired with the eight closest rejected images in the same visual cluster, measured by centered TIPS and SigLIP cosine similarity. The control gives those same sets of rejected images to other keepers in the cluster. Average similarity is {float(a['cos_matched']):.3f} for matched pairs and {float(a['cos_permuted']):.3f} after reassignment.</p>
<p>Alternative fits use the 818 hardest misses, all 2,091 keepers, only the highest-scoring fifth of passes per group, or just the closest pass. Each learns a linear score adjustment using family-held-out training scores. The combined row adds the primary correction to the 12-group model.</p>
<h2>Before bias adjustment</h2><p>Equal FP uses the original count of 187 blind or 45 survey false positives. Hard hits started below 26.9%. Shift is the extra offset used below.</p>"""+table(['Model','Shift','Blind hits','FP','Equal FP','Hard','Survey hits','FP','Equal FP','Hard'],rows)+f"""
<h2>Adjusted to 45 selection false positives</h2>
<p>Each new model uses a frozen bias chosen on 3,596 selection examples seen by the original head. Bias only gives original hits at each observed cost. Equal FP gives hits at the original cost. Both use evaluation labels retrospectively. The primary model is Eight nearest. Paired 95% intervals for extra hits versus reassignment at original cost are {ci[0]} blind and {ci[1]} survey. The reviews have been used repeatedly.</p>""")
