"""Fixed linear-head weight transfers and standalone refits."""
from keeper_survey import np,out,s,y,shift
from keeper_correction import publish,val,te,blind,table,hits,cost,at
out=out.parent/'keeper-redistribute'
a=dict(np.load(out/'scores.npz'))
ev=a.pop('ev')
np.testing.assert_array_equal(ev,np.r_[val,te,blind])
def extend(u):
    z=np.zeros_like(s,dtype=float)
    z[ev]=u
    return z
names={'confident':'Confident to hard','half':'Half transfer','accepted':'Accepted to hard','near':'Accepted to near','smooth':'Smooth','random':'Random'}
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
for k in ['confident','accepted','near']:
    z=s+d[k]
    models[names[k]+' · 45']=z+shift(z,val,45)
moves=[]
for name,z in models.items():
    p=blind[y[blind]]
    strong=p[s[p]>=1]
    moves.append([name,sum(z[strong]<s[strong]),sum(z[strong]<0),sum(z[p[s[p]<-1]]>=0),sum(z[p[(s[p]<0)&(s[p]>=-1)]]>=0)])
print('moves',moves)
from keeper_five_curve import paired
winner=models['Accepted to hard · 45']
intervals=[paired(dict(Original=s,Specialists=winner),y,i,cost(s,i)) for i in [blind,te]]
print('Secondary intervals',intervals)
publish(out,models,d['confident'],f"""<small>KEEPER STUDY &nbsp; / &nbsp; <a href="keeper-reweight.html">INCREASED WEIGHTS</a></small>
<h1>Redistributing keeper weight</h1>
<p><b>No hard blind keeper crossed 50%.</b> The main transfer lowered 77 of 83 confident keeper scores and retained all 83. It recovered four near misses but lost seven prior hits. Several flowing and radial patterns dropped below threshold. The secondary Accepted to hard · 45 gained four net blind hits but lost four survey hits. Its paired 95% intervals for extra hits at equal cost were {intervals[0]} on blind reviews and {intervals[1]} on the survey. These are exploratory comparisons.</p><p>All fits keep total positive weight fixed at 2,091 and leave pass weights unchanged. Scores for training examples exclude each artwork family. Confident keepers start at 73.1% or higher, accepted at 50% or higher. Hard misses score below 26.9%, near misses between that boundary and 50%. Transfers divide 90% of donor weight evenly among recipients, or 50% for Half transfer. Smooth adds 1.2 times the gap between mean keeper probability and the individual probability. Random permutes the Accepted to hard weights.</p>
<h2>Blind confidence changes</h2><p>Lowered counts any score reduction among 83 confident blind keepers. Lost counts those that crossed below 50%.</p>"""+table(['Transfer','Lowered','Lost','Hard hits','Near hits'],moves)+"""
<h2>Standalone fits</h2><p>Hits count human keepers scoring at least 50%. Equal compares each ranking at the original cost of 187 blind or 45 survey false positives. Hard hits use the original classifier’s 26.9% boundary on evaluation images.</p>"""+table(['Fit','Blind hits','FP','Equal','Hard','Survey hits','FP','Equal','Hard'],rows)+"""
<h2>Weight changes applied to the original</h2>
<p>Subtract the plain linear fit from each weighted fit and add the full change, including intercept, to the original. Rows marked 45 choose an additional intercept on 3,596 selection examples to allow 45 false positives. The original head saw these selection examples. Bias only gives original hits at each row’s FP count, and equal FP gives hits at the original cost. These comparisons are retrospective on reused reviews. The primary correction is Confident to hard.</p>""")
