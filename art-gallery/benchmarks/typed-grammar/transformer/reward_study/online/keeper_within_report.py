"""Transfer equal total weight within groups of visually similar training keepers."""
from keeper_survey import np,out,s,y,shift
from keeper_correction import publish,val,te,blind,table,hits,cost,at
out=out.parent/'keeper-within'
a=dict(np.load(out/'scores.npz'))
previous=dict(np.load(out.parent/'keeper-redistribute/scores.npz'))
ev=a.pop('ev')
np.testing.assert_array_equal(ev,np.r_[val,te,blind])
np.testing.assert_array_equal(ev,previous['ev'])
np.testing.assert_allclose(a['plain'],previous['plain'],atol=.0002)
def transfer(delta):
    z=s.astype(float).copy()
    z[ev]+=delta
    return z
names={'six':'6 groups','twelve':'12 groups','fine':'24 groups','random':'Random groups','near':'Near misses','confident':'Confident donors','half':'Half transfer'}
raw={'Global':transfer(previous['accepted']-previous['plain'])}
raw.update({name:transfer(a[k]-a['plain']) for k,name in names.items()})
models={'Original':s}
offsets={}
for label,z in raw.items():
    offsets[label]=shift(z,val,45)
    models[label]=z+offsets[label]
rows=[]
for label,z in raw.items():
    row=[label,f'{offsets[label]:+.3f}']
    for i in [blind,te]:
        row.extend([hits(z,i),cost(z,i),at(z,i,cost(s,i))])
    rows.append(row)
print('unadjusted',rows)
z=models['12 groups']
groups=[]
for j in range(12):
    i=blind[(a['group'][blind]==j)&y[blind]]
    groups.append([j+1,len(i),hits(s,i),hits(models['Global'],i),hits(z,i),sum((s[i]<0)&(z[i]>=0)),sum((s[i]>=0)&(z[i]<0))])
print('groups',groups)
from keeper_five_curve import paired
ci=[paired(dict(Original=models['Global'],Specialists=z),y,i,cost(s,i)) for i in [blind,te]]
print('interval vs global',ci)
publish(out,models,z-s,f"""<small>KEEPER STUDY &nbsp; / &nbsp; <a href="keeper-redistribute.html">GLOBAL REDISTRIBUTION</a></small>
<h1>Redistribution within visual groups</h1>
<p><b>Twelve groups recovered 21 blind keepers and lost 13 while accepting 11 fewer passes.</b> On the survey the same adjustment lost six hits overall. Rough layered textures appear among the strongest recoveries. A quiet teal gradient and a strongly organized radial pattern were lost. Some newly accepted passes have similarly dense surface detail.</p><p>We clustered 2,091 training keepers by cosine similarity of centered TIPS and SigLIP features. Each keeper scoring at least 50% when its artwork family was excluded donated 90% of its weight to keepers below 26.9% in the same cluster. Each cluster’s total stays fixed. We tested six, twelve and twenty-four groups. The primary model uses twelve.</p>
<p>Controls use random groups, recipients from 26.9% to 50%, donors above 73.1%, or a half-weight transfer. All four controls use twelve groups. Global uses one pool. Each change in fitted linear weights is added to the original head.</p>
<h2>Before intercept adjustment</h2><p>Equal FP uses the original false-positive count. Shift is the additional logit offset for the adjusted review below.</p>"""+table(['Model','Shift','Blind hits','FP','Equal FP','Survey hits','FP','Equal FP'],rows)+"""
<h2>Blind keepers by cluster after adjustment</h2>"""+table(['Group','Keepers','Original','Global','Within','Recovered','Lost'],groups)+f"""
<h2>At 50% with frozen offsets</h2><p>Offsets allow 45 selection false positives across 3,596 images. The original head saw that split and keeps its original intercept. Bias only gives original hits at each row’s FP count. Equal FP gives hits at the original count. Both comparisons are retrospective. Hard hits originally scored below 26.9%. Paired 95% intervals against global redistribution at equal cost were {ci[0]} blind and {ci[1]} survey. These studies reuse the same reviews.</p>""")
