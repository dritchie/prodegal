from keeper_survey import np,out,s,y,shift
from keeper_correction import publish,val,te,blind,table,hits,cost,at
from scipy.special import expit
from keeper_five_curve import paired
out=out.parent/'keeper-bidir'
q=np.load(out.parent/'keeper-within/scores.npz')
np.testing.assert_array_equal(q['ev'],np.r_[val,te,blind])
b=s.astype(float).copy()
b[q['ev']]+=q['twelve']-q['plain']
a=np.load(out/'scores.npz')
assert np.isfinite(a['d']).all() and not a['d'][:,0].any()
assert abs(a['e']).max()<.1
old=np.load(out.parent/'keeper-actcut/scores.npz'); np.testing.assert_array_equal(old['indices'],a['indices']); random=s+old['d'][:,2]
models={'Original':s,'cut_64':random+shift(random,val,45)}
for idx in a['indices']:np.testing.assert_array_equal(np.sort(idx),np.arange(len(idx)))
rows=[]
for name,d in zip(a['settings'][1:],a['d'].T[1:]):
    r=s+d
    models[name]=r+shift(r,val,45)
    g=b+d+shift(b+d,val,45)
    rows.append([name,hits(r,blind),cost(r,blind),at(s,blind,cost(r,blind)),hits(r,blind[s[blind]<-1]),hits(g,blind),cost(g,blind),at(g,blind,187),hits(g,te),cost(g,te),at(g,te,45)])
z=models['near_64']
ci=[paired(dict(Original=models['cut_64'],Specialists=z),y,i,cost(s,i)) for i in [blind,te]]
print(ci,rows)
publish(out,models,z-s,f"""<h1>Bidirectional MLP edits</h1>
<p>Near 64 recovered a faint spiral, lost a luminous curve and two other keepers, and admitted several dense textures. Reversing the direction improved both sets at 16 channels per end, an exploratory result from twelve settings.</p><p>Measure how much a small change to each final MLP output column affects the logit on 18,129 training images using the activation times its gradient. Rank by the difference in mean sensitivity between keepers and rejects. Halve the lowest 16, 64 or 256 columns and multiply the same number at the top by 1.5 and recompute exact scores. Near uses family-held-out logits from −1 to 0, hard uses below −1, all uses every training image. Reverse takes the opposite end of the near ranking.</p>
<p>Primary comparison near 64 versus the previous near 64 suppression. Paired 95% intervals for extra equal-cost hits are {ci[0]} blind and {ci[1]} survey. Selection offsets target 45 false positives. The original head saw selection images. Equal FP and bias-only comparisons are retrospective on reused reviews. Hard hits started below 26.9%.</p>
<h2>Raw edit and combination with 12 groups</h2><p>Raw uses no offset. From Blind onward, columns include the group adjustment and selection offset.</p>"""+table(['Edit','Raw hits','FP','Bias only','Hard','Blind','FP','Equal','Survey','FP','Equal'],rows)+"""<h2>Selection-adjusted edits alone</h2>""")
