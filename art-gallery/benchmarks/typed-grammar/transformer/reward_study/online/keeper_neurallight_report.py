from keeper_opbias_report import *
from keeper_opaudit import attach
out=out.parent/'keeper-neurallight'
out.mkdir(exist_ok=True)
cache=np.load('../../../portable/runtime/mirrors/aerlevsedi/scratch/keeper12088/keeper-featuretransfer/dataset.npz')
np.testing.assert_allclose(cache['s'],s[blind],atol=.0003)
def unit(x):return x/np.linalg.norm(x,axis=-1,keepdims=True)
features=unit(cache['x'].reshape(3000,5,2,768)[:,0].astype(float))
v=enc['parts'][:,7]
res=v-v[val].mean()-(s-s[val].mean())*np.cov(v[val],s[val])[0,1]/np.var(s[val],ddof=1)
res=np.clip(res/res[val].std(),-2,2)
base=anchor.copy()
base[base>0]*=np.exp(-.25*res[base>0])
models={'Original':s,'Peak agree':anchor,'Block 10':base}
signals={}
rows=[]
for j,(key,col) in enumerate([('TIPS',2),('SigLIP2',0)]):
    pair=unit(np.load('../models163/lighting/relief-'+key+'.npy')[:,col].astype(float)).reshape(-1,2,768)
    delta=pair[:,0]-pair[:,1]
    loo=(delta*unit(delta.sum(0)-delta)).sum(1)
    d=features[:,j]@unit(delta.mean(0))
    signals[key]=(d-d[:1500].mean())/d[:1500].std()
    m=ops['relief treatment']
    rows.append([key,len(delta),int(sum(loo>0)),*[round(float(signals[key][i&m].mean()-signals[key][i&~m].mean()),3) for i in [np.arange(3000)<1500,np.arange(3000)>=1500]]])
signals['Mean']=np.mean(list(signals.values()),axis=0)
for name,d in signals.items():
    for weight in [.1,.2,.3,-.1]:
        z=base.copy()
        z[blind]+=np.maximum(base[blind],0)*np.expm1(-weight*np.clip(d,-2,2))
        assert np.array_equal(z>=0,anchor>=0)
        models[f'{name} {weight:g}']=z
primary='Mean 0.2'
print(rows)
for k,z in models.items():print(k,result(z,blind))
html=header+"""<h1>Relief directions from matched embeddings</h1>
<p>Mean 0.2 reduced relief representation to 74% but lost two top-50 keepers. A concentric triangle still leads, alongside a soft violet arc and a dense blue texture. Earlier reports were corrected to include older palette-bearing relief operations as paint.</p><p>Average the difference between normalized relief and palette embeddings from 77 archived pairs. Project final encoder features onto each direction, standardizing on the first 1,500 blind images without votes. Correct means the relief rendering projects higher when its own pair is excluded. Early and late show the mean proxy difference between draws with and without relief paint in standard deviations.</p>"""+table(['Encoder','Pairs','Correct','Early','Late'],rows)+"""
<p>Starting with the SigLIP block 10 adjustment, scale positive logits by exp(−weight × proxy), clipping the proxy at ±2. Mean averages both standardized proxies. Primary test Mean 0.2. No graph labels enter scoring. These uncalibrated adjustments preserve all 50% decisions. Only the 3,000 blind images have cached joint embeddings for this test. Equal FP and bias-only comparisons are retrospective on reused reviews. Hard hits started below 26.9%.</p>"""+table(['Model','Hits','Recovered','Lost','FP','Bias only','Equal FP','Hard'],[[k,*result(z,blind)] for k,z in models.items()])
(out.parent/(out.name+'.html')).write_text(html+'</html>')
attach(out,models,primary)
