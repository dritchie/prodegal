from keeper_survey import np,out,s,y,shift
from keeper_correction import publish,val,te,blind,table,hits,cost,at
from scipy.special import expit
from keeper_five_curve import paired
out=out.parent/'keeper-foldcut'
q=np.load(out.parent/'keeper-within/scores.npz')
np.testing.assert_array_equal(q['ev'],np.r_[val,te,blind])
b=s.astype(float).copy()
b[q['ev']]+=q['twelve']-q['plain']
a=np.load(out/'scores.npz')
assert np.isfinite(a['d']).all() and not a['d'][:,0].any()
assert abs(a['e']).max()<.1
models={'Original':s}
rows=[]
for name,d in zip(a['settings'][1:],a['d'].T[1:]):
    r=s+d
    models[name]=r+shift(r,val,45)
for j in range(6):
    f,r=[models[f'{k}{j}_16'] for k in ['forward','reverse']]
    rows.append([j,*[v for i in (blind,te) for v in (hits(r,i)-hits(f,i),cost(r,i)-cost(f,i),at(r,i,cost(s,i))-at(f,i,cost(s,i)))]])
sim=a['stats'][np.triu_indices(5,1)]
print(a['counts'],sim,rows)
z=models['reverse5_16']
ci=[paired(dict(Original=models['forward5_16'],Specialists=z),y,i,cost(s,i)) for i in [blind,te]]
print(ci)
publish(out,models,z-s,f"""<h1>Does reversing the edit transfer across families?</h1>
<p>At equal cost, reversal beat forward on four blind comparisons and tied once. The reversed consensus still trailed the original by one blind keeper. It recovered soft flowing forms and curved bands, lost fine magenta lines, and admitted a vivid green ripple and repetitive textures.</p><p>Derive each sensitivity direction using just one of five disjoint training family folds. Match within twenty score bins from −1 to zero, skipping bins without rejects. Eligible keeper counts are {a['counts'].tolist()}. Pairwise direction cosines range from {sim.min():.2f} to {sim.max():.2f} with mean {sim.mean():.2f}. Fold labels 0–4 identify the source of each edit. Row 5 averages the five unit directions before channel selection.</p>
<p>Forward multiplies the top 16 columns by 1.5 and bottom 16 by 0.5. Reverse swaps factors. Each offset targets 45 selection false positives. All edits share the original encoder and reused evaluations. These are not independent test sets. The original head saw selection images. Equal FP and bias-only counts are retrospective. Hard hits started below 26.9%.</p>
<h2>Reverse minus forward</h2><p>Paired 95% intervals for consensus at matched cost are {ci[0]} blind and {ci[1]} survey. The visual comparison uses reverse consensus versus original.</p>"""+table(['Source','Blind hits','FP','Equal','Survey hits','FP','Equal'],rows))
