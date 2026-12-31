"""Sensitivity to kernel shape, history, and localized competition at step 6250."""
from coverage_compare import *
T,K,q=load(6250)
past=[load(s) for s in range(4000,6250,250)]
H=np.concatenate([r[0] for r in past])[-4096:]
Q=np.concatenate([r[2] for r in past])[-4096:]
rows=inputs(6250)
b=np.array([r['id']//128 for r in rows])
rad=np.array([r['rad'] for r in rows])
for gamma,mult in [(12,1),(8,1),(16,1),(12,.25),(12,4)]:
    # Fix median total historical strength at the reference setting to isolate locality.
    z=strengths(H,Q,gamma)[2]
    if gamma==12 and mult==1: level=np.median(z.sum(0))
    factor=level/np.median(z.sum(0))*mult
    z*=factor
    a=strengths(T,q,gamma)[2]*factor
    h=z.sum(0)
    v=np.zeros(len(q))
    for j in range(4):
        i=b==j
        v[i]=marginal(a[i],h,False)@w
    if gamma==12 and mult==1:ref=v.copy()
    top=v.argsort()[-24:]
    print(gamma,mult,'median load, rho, overlap, coverage, low coverage, radial count, q, top8 share',
        round(np.median(h),3),round(spearmanr(ref,v).statistic,3),len(set(top)&set(ref.argsort()[-24:])),
        round(T[top].max(0)@w,4),round(np.average(T[top].max(0)[y<.2],weights=w[y<.2]),4),rad[top].sum(),round(q[top].mean(),3),
        round(np.median(np.sort(z,axis=0)[-8:].sum(0)/z.sum(0)),3))
    if gamma!=12 or mult!=1:continue
    # For each of the top 24, add a controlled number of copies of its closest
    # other draw or an equal number of copies of a random other draw.
    rng=np.random.default_rng(22)
    for n in [1,8,32,128]:
        ratios=[]
        for i in top:
            other=np.flatnonzero(np.arange(len(q))!=i)
            close=other[K[i,other].argmax()]
            base_credit=-np.expm1(-a[i])*np.exp(-h-a[b==b[i]].sum(0)+a[i])*w
            assert abs(base_credit.sum()-v[i])<1e-10
            ratios.append([base_credit@np.exp(-n*a[j])/v[i] for j in [i,close,*rng.choice(other,24)]])
        r=np.array(ratios)
        print(n,'median remaining credit: copies, nearest, random',np.median(r[:,0]),np.median(r[:,1]),np.median(r[:,2:]))
