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
out=out.parent/'keeper-localgap'
out.mkdir(exist_ok=True)
g=q['group']
def local(x):
    r=np.zeros_like(x)
    for j in np.unique(g):
        ref=x[val[g[val]==j]]
        r[g==j]=(x[g==j]-ref.mean())/ref.std()
    return r
m=local(total)
models={'Original':s}
for name,r in [('12 groups',b),('Global',s-.25*standard(total)),('Local',s-.25*m),
               ('Reverse',s+.25*m),('Local layers',s-.25*local(gap)),
               ('Groups + local',b-.25*m),('Groups + reverse',b+.25*m)]:
    models[name]=r+shift(r,val,45)
z=models['Local']
ci=[paired(dict(Original=models['Global'],Specialists=z),y,i,cost(s,i)) for i in [blind,te]]
rows=[]
for j in np.unique(g):
    row=[j]
    for i in [blind,te]:
        h=i[g[i]==j]
        row.extend([hits(z,h)-hits(s,h),cost(z,h)-cost(s,h)])
    rows.append(row)
print(ci,rows)
publish(out,models,z-s,f"""<h1>Encoder disagreement within visual groups</h1>
<p>Local agreement gained two survey keepers and lost three blind keepers overall. Only one group gained blind hits. The recovered peach shape stands out against blue, while the lost red curves use broad dark spaces. New false positives include a washed-out pink texture and a busy, high-contrast field.</p><p>Compare TIPS and SigLIP totals standardized on selection images. Local subtracts 0.25 logits per standard deviation of absolute difference relative to each visual group’s selection distribution. Global uses one distribution. Reverse rewards disagreement. Local layers uses the mean gap over five standardized layer pairs. Groups adds the 12-group correction.</p>
<p>Offsets target 45 selection false positives. The original head saw selection images. Equal FP and bias-only comparisons use evaluation labels retrospectively. Paired 95% intervals for local minus global hits at equal cost are {ci[0]} blind and {ci[1]} survey. Reviews are reused. Hard hits started below 26.9%.</p>
<h2>Local changes versus original at 50%</h2>"""+table(['Group','Blind hit Δ','FP Δ','Survey hit Δ','FP Δ'],rows))
