from keeper_survey import np,out,s,y,shift
from keeper_correction import publish,val,te,blind,table,hits,cost,at
from scipy.special import expit
from keeper_five_curve import paired
out=out.parent/'keeper-confmatch'
q=np.load(out.parent/'keeper-within/scores.npz')
np.testing.assert_array_equal(q['ev'],np.r_[val,te,blind])
b=s.astype(float).copy()
b[q['ev']]+=q['twelve']-q['plain']
a=np.load(out/'scores.npz')
assert np.isfinite(a['d']).all() and not a['d'][:,0].any()
assert abs(a['e']).max()<.1
old=np.load(out.parent/'keeper-bidir/scores.npz')
models={'Original':s}
for i in (1,10):
    r=s+old['d'][:,i]
    models['Prior '+old['settings'][i]]=r+shift(r,val,45)
print(a['stats'])
for idx in a['indices']:np.testing.assert_array_equal(np.sort(idx),np.arange(len(idx)))
rows=[]
for name,d in zip(a['settings'][1:],a['d'].T[1:]):
    r=s+d
    models[name]=r+shift(r,val,45)
    g=b+d+shift(b+d,val,45)
    rows.append([name,hits(r,blind),cost(r,blind),at(s,blind,cost(r,blind)),hits(r,blind[s[blind]<-1]),hits(g,blind),cost(g,blind),at(g,blind,187),hits(g,te),cost(g,te),at(g,te,45)])
z=models['matched_16']
ci=[paired(dict(Original=models['Prior near_16'],Specialists=z),y,i,cost(s,i)) for i in [blind,te]]
print(ci,rows)
publish(out,models,z-s,f"""<h1>Matching baseline confidence</h1>
<p>Matching nearly eliminated the confidence gap but preserved the direction of the channel contrast. Reversal still did better. Matched 16 gained a faint spiral, lost a magenta swirl, and admitted repetitive rings and stripes.</p><p>For training logits between −1 and zero, weight rejected images to match the keeper counts in twenty equal-width bins of family-held-out confidence. Mean logit difference changes from {a['stats'][0]:.5f} to {a['stats'][1]:.5f}. Cosine similarity between original and matched sensitivity contrasts is {a['stats'][2]:.3f}.</p>
<p>Multiply the highest-ranked channels by 1.5 and the lowest by 0.5. Reverse swaps directions. Shuffle permutes votes within bins once. Removed uses the original contrast minus the matched contrast.</p>
<p>Primary comparison matched 16 versus prior near 16. Paired 95% intervals for extra equal-cost hits are {ci[0]} blind and {ci[1]} survey. Selection offsets target 45 false positives. The original head saw selection images. Equal FP and bias-only comparisons are retrospective on reused reviews. Hard hits started below 26.9%.</p>
<h2>Raw edit and combination with 12 groups</h2><p>Raw uses no offset. From Blind onward, columns include the group adjustment and selection offset.</p>"""+table(['Edit','Raw hits','FP','Bias only','Hard','Blind','FP','Equal','Survey','FP','Equal'],rows)+"""<h2>Selection-adjusted edits alone</h2>""")
