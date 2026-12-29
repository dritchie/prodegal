"""Build local gallery after syncing keeper-mmd/. Run from online/."""
from pathlib import Path
exec(Path('head_bench_report.py').read_text().split('models={}')[0])
from scipy.special import softmax,entr
from scipy.linalg import solve_triangular
from shutil import copyfile
import sys
raw_reward='--raw' in sys.argv
hybrid='--hybrid' in sys.argv or raw_reward
cache=Path('keeper-mmd');hc=Path('keeper-raw' if raw_reward else 'keeper-hybrid')
out=root/(hc if hybrid else cache);out.mkdir(exist_ok=True)
m=dict(np.load(cache/'meta.npz'));tr=m['tr'];n=len(tr)
assert np.array_equal(m['te'],target)
p=expit(scores['base']);truth=np.r_[test,np.full(len(rows),np.nan),y]
spaces=['tips','siglip','dino','mix']
methods=['Empirical','Partial','Full','Coverage']
levels=[.1,.5,1.5]
def kl(w):return float(np.log(len(w))-entr(w).sum())
def tilt(s,b):
 lo=0.;hi=1e5
 for _ in range(48):
    t=(lo+hi)/2;w=softmax(s*t)
    if kl(w)<b:lo=t
    else:hi=t
 return w
def sat(p):return .4*np.log(3.5)*np.expm1(-p/.125)/np.expm1(-2.)
def dpp(b):
 # Estimate gradient of expected log determinant for i.i.d. collections of 128.
 ix=m['shared'];np.testing.assert_allclose(m['q'],p[ix],atol=1e-6)
 a=np.sqrt(np.expm1(sat(p[ix]))+.7)
 grams=[]
 for k in ['live','early','graph']:
    h=unit(m[k].astype(float));v=unit(h-(m['center'] if k=='live' else h.mean(0)))*a[:,None]
    grams.append(v@v.T)
 rng=np.random.default_rng(67);q=np.ones(len(a))/len(a)
 for it in range(16):
    gain=0
    for _ in range(6):
        j=rng.choice(len(a),127,p=q)
        for G in grams:
            L=np.linalg.cholesky(.3*np.eye(127)+G[np.ix_(j,j)])
            v=solve_triangular(L,G[j],lower=True,check_finite=False)
            gain+=np.log(.3+G.diagonal()-(v*v).sum(0))
    avg=gain if not it else .75*avg+.25*gain
    q=tilt(avg,b)
 return q
g=m['dino'];t=g[:n];bon=labels[tr];orig=tr<12088
def mass(c,w):return np.bincount(c,weights=w,minlength=32)
ct=[]
for mask in [orig,~orig,tr>=0]:
 a=mass(t,mask*1.);h=mass(t,mask*bon)
 ct.append([a,h])
ct=np.array(ct).astype(int)
rare=np.argsort(ct[0,1])[:8]
print('source',ct.sum(-1),'rare',rare)
ops=np.array([[k in set(map(family,r['ops'])) for k in names] for r in rows],float)
paths=[Path('keeper-mmd/initial')/f'{i}.webp' for i,r in enumerate(json.load(gzip.open(files[0]))) if 'q' in r]
paths+= [f.parent/f'{i}.webp' for f in files[1:] for i,r in enumerate(json.load(gzip.open(f))) if 'q' in r]
from PIL import Image
from scipy.cluster.vq import kmeans2
def descriptor(path):
 with Image.open(path) as im:
    im.draft('RGB',(64,64))
    rgb=np.asarray(im.convert('RGB').resize((64,64)),float)/255
 gray=rgb.mean(2)
 fft=np.abs(np.fft.rfft2(gray-gray.mean()))**2
 r=np.hypot(np.fft.fftfreq(64)[:,None],np.fft.rfftfreq(64)[None,:])*64
 power=np.histogram(r,[.5,2,4,8,16,24,50],weights=fft)[0]
 cells=gray.reshape(4,16,4,16)
 return np.r_[rgb.mean((0,1)),rgb.std((0,1)),np.log1p(power),cells.std((1,3)).flatten(),cells.mean((1,3)).flatten()]
if not (cache/'pixel.npy').exists():
 desc=np.stack([descriptor(f) for f in paths+[root/path for path in images]])
 np.save(cache/'pixel.npy',desc)
desc=np.load(cache/'pixel.npy')
def partition(x):return kmeans2((x-x.mean(0))/x.std(0),32,iter=40,minit='++',seed=521)[1]
pixel=np.r_[np.full(len(test),-1),partition(desc[:len(rows)]),partition(desc[len(rows):])]

results=[];pics={};stress=[];freq=[]
policies=list(map(str,np.unique(arm))) if hybrid else []
for pool in ['random','active','blind','epoch','shared']+policies:
 if pool in policies:m[pool]=m['blind'][arm==pool]
 if not hybrid:z=dict(np.load(cache/(pool+'.npz')))
 ix=m[pool];c=g[n+ix]
 if hybrid:
    h=dict(np.load(hc/(pool+'.npz')))
    np.testing.assert_allclose(h['prob'],p[ix],atol=1e-6)
    for key in ['tr','te','dino','blind']:np.testing.assert_array_equal(m[key],np.load(hc/'meta.npz')[key])
 Y=truth[ix];graph=pool in ('epoch','shared')
 if graph:Y=p[ix]
 def record(name,b,w):
    w=w.astype(float);w/=w.sum()
    assert min(w)>=0 and kl(w)<b+.002
    dist=mass(c,w)
    breadth=[np.exp(entr(mass(m[k][n+ix],w)).sum()) for k in spaces[:3]]
    row=[pool,name,b,kl(w),w@Y,*breadth,max(dist),dist[rare].sum(),1/(w@w)]
    row.append(float(np.exp(entr(mass(pixel[ix],w)).sum())) if pixel[ix[0]]>=0 else None)
    if raw_reward:row.extend([w@(p[ix]>=.5),w@p[ix]])
    results.append(row)
    if graph:
        ii=ix-len(test);f=w@ops[ii]
        freq.append([pool,name,b,w@np.array([rows[i]['nodes'] for i in ii]),np.exp(entr(f/f.sum()).sum()),*f])
    if pool in ['blind','shared','epoch']+policies:
        # Independent draws with replacement, shared Gumbel noise across models.
        draw=(np.log(w.clip(1e-100))+np.random.default_rng(846).gumbel(size=(32,len(w)))).argmax(1)
        arr=[]
        for j in draw:
            i=ix[j]-len(test)
            if graph:
                dest=out/f'{i}.webp'
                if not dest.exists():copyfile(paths[i],dest)
                arr.append([out.name+'/'+dest.name,round(float(Y[j]),4),int(c[j])])
            else:arr.append([images[i-len(rows)],int(Y[j]),int(c[j])])
        pics[f'{pool}/{name}/{b}']=arr
 record('Uniform',0,np.ones(len(ix)))
 for bi,b in enumerate(levels):
    if raw_reward:record('MoE raw',b,tilt(p[ix],b))
    else:record('MoE saturated',b,tilt(sat(p[ix]),b))
    if pool=='shared' and not raw_reward:record('Triple DPP',b,dpp(b))
    for k in spaces:
        if hybrid:
            if raw_reward:
                if k!='tips':continue
                old=np.load(cache.with_name('keeper-hybrid')/(pool+'.npz'))
                for lam,w in zip(old['strength'],old[k][bi]):record(f'sat {lam:g}',b,w)
            for lam,w in zip(h['strength'],h[k][bi]):
                record(f'{k} {lam:g}',b,w)
            record(k+' MMD',b,h[k][bi,-1])
            continue
        for j,w in enumerate(z[k][bi,:8]):
            record(k+' '+methods[j%4]+(' R' if j>=4 else ''),b,w)
        if pool=='random':
            for j,(key,h) in enumerate(m['tags'][8:],8):
                l,seed,drop=map(int,key.split('-'));r=int(h)
                w=z[k][bi,j].astype(float);ref=z[k][bi,4+r].astype(float)
                mask=c==l
                stress.append([k,b,methods[r],l,seed,drop,w[mask].sum()/ref[mask].sum(),abs(w-ref).sum()/2,w@Y-ref@Y])
 print(pool,'done',flush=True)
def write(name,header,rr):
 with (out/(name+'.csv')).open('w') as f:
    wr=csv.writer(f);wr.writerow(header);wr.writerows(rr)
write('results','pool method budget KL rate tips siglip dino largest rare ESS pixel'.split()+(['high','predicted'] if raw_reward else []),results)
if not hybrid:write('stress','encoder budget method cluster seed drop retained TV change'.split(),stress)
write('operations',['pool','method','budget','nodes','effective_ops',*names],freq)
summary=[]
for k in ([] if hybrid else spaces):
 for b in levels:
    for drop in [50,75,90]:
        for h in methods:
            a=np.array([r[6:] for r in stress if r[0]==k and r[1]==b and r[5]==drop and r[2]==h])
            summary.append([k,b,drop,h,*a.mean(0)])
(out/'data.json').write_text(json.dumps(dict(rows=results,stress=summary,ct=ct.tolist(),pics=pics,ops=[r[:5]+[r[5+names.index(k)] for k in ['curl','relief','iridescent','hybrid']] for r in freq]),allow_nan=False))
