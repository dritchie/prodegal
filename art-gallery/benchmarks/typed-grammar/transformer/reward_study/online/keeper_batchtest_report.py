from keeper_survey import np,out,s,y,shift
from keeper_correction import publish,val,te,blind,table,hits,cost,at
from scipy.special import expit
from keeper_five_curve import paired
out=out.parent/'keeper-penheads'
q=np.load(out.parent/'keeper-within/scores.npz')
np.testing.assert_array_equal(q['ev'],np.r_[val,te,blind])
b=s.astype(float).copy()
b[q['ev']]+=q['twelve']-q['plain']
a=np.load(out/'scores.npz')
assert np.isfinite(a['d']).all() and not a['d'][:,0].any()
assert abs(a['e']).max()<.1
prior=np.load(out.parent/'keeper-headcut/scores.npz')
np.testing.assert_allclose(a['d'][:,1],prior['d'][:,10],atol=.001)
models={'Original':s}
rows=[]
out=out.parent/'keeper-batchtest'
out.mkdir(exist_ok=True)
for h in [7,4,-1]:
    z=b+a['d'][:,np.flatnonzero((a['settings']==[h,9]).all(1))[0]]
    name=f'{h if h>=0 else "–"} / 9'
    for n in [25,100,500,1500]:
        rng=np.random.default_rng(2441+n)
        first=z.copy()
        for title,i in [('Blind',blind),('Survey',te),('Selection',val)]:
            count=np.zeros(len(i))
            vals=[]
            for trial in range(100 if title!='Selection' else 1):
                group=rng.permutation(len(i))//n
                p=np.lexsort((z[i],group))
                r=np.empty(len(i))
                r[p]=s[i][np.lexsort((s[i],group))]
                if not trial:first[i]=r
                pos=r>=0
                count+=pos
                assert pos.sum()==sum(s[i]>=0)
                t=np.sort(r[~y[i]])[::-1]; k=cost(s,i)
                vals.append([(pos&y[i]).sum(),(pos&~y[i]).sum(),(pos&y[i]&(s[i]<-1)).sum(),(r[y[i]]>=(t[k-1]+t[k])/2).sum()])
            if title=='Selection':continue
            v=np.array(vals)
            lo,hi=np.percentile(v[:,0],[5,95])
            row=[name,n,title,*[f'{x:.1f}' for x in v.mean(0)],f'{lo:g}–{hi:g}',sum(v[:,0]>hits(s,i)),sum((count>0)&(count<100))]
            rows.append(row)
            if h==4: print(row)
        models[f'{name} · {n}']=first
z=models['4 / 9 · 500']
publish(out,models,z-s,"""<h1>Does batch membership change the decision?</h1>
<p>For 4 / 9, batches of 500 beat the original on all blind partitions and only two survey partitions. In the first partition, a cloudlike composition crossed upward, a magenta spiral fell below threshold, and repeated floral motifs became false positives.</p><p>100 random partitions per size and split, paired across edits. The two blind archives are pooled before shuffling. Each batch assigns the original sorted logits to the edited ranking, preserving positive call counts exactly. The last batch may be smaller. The range covers the 5th to 95th percentiles over partitions of these same images. Wins count partitions beating the original. Flips count images crossing 50% at least once across partitions.</p>
<h2>Partition averages</h2>"""+table(['Heads','Size','Split','Hits','FP','Hard','Equal FP','Hit range','Wins','Flips'],rows)+"""
<h2>First partition only</h2><p>Visual examples use 4 / 9 with batches of 500. Hard hits started below 26.9%. Equal FP and bias-only comparisons use evaluation labels retrospectively. These reviews informed head choice. Repartitioning measures sensitivity to grouping, not generalization to new images.</p>""")
