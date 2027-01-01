from keeper_opbias_report import *
from keeper_opaudit import attach
out=out.parent/'keeper-lightstrength'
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
texture=np.load(out.parent/'keeper-structure/scores.npz')['x'][blind,0]
detail=np.clip(1-texture,0,1)
strength=np.clip(signals['TIPS'],0,2)
for name,d in [('TIPS',strength),('Detailed',strength*detail),('Both',np.clip(np.minimum(signals['TIPS'],signals['SigLIP2']),0,2)),('Detail control',detail)]:
    for weight in [.2,.5]:
        z=base.copy()
        z[blind]+=np.maximum(0,base[blind])*np.expm1(-weight*d)
        assert np.array_equal(z>=0,anchor>=0)
        models[f'{name} {weight:g}']=z
primary='Detailed 0.5'
html=header+"""<h1>Selective relief attenuation</h1>
<p>Detailed 0.5 retained 33 human keepers in the pooled top 50. A soft arc and a blue textured field rose into the top five alongside a concentric triangle. Relief paint still occurred in 24 of the newer top 25. Detail control 0.5 brought both archives’ score gaps closer to zero but lost one pooled top-50 keeper.</p><p>Use the 77 matched relief-palette pairs to estimate an image-only lighting direction. Starting from the block 10 adjustment, attenuate positive logits by exp(−weight × strength). TIPS uses only positive standardized projections up to two standard deviations. Detailed multiplies that signal by one minus the coarse-to-total grayscale contrast ratio. Both requires positive evidence from both encoders and uses the smaller response. Detail control omits the lighting direction.</p>
<p>Projection scores use the early batch for standardization without votes. No graph metadata enters scoring. The primary test is Detailed 0.5. Only blind embeddings were available locally. Scores are uncalibrated. Reviews informed the hypotheses. Equal FP and bias-only counts are retrospective. Hard hits started below 26.9%.</p>"""
html+=table(['Model','Hits','Recovered','Lost','FP','Bias only','Equal FP','Hard'],[[k,*result(z,blind)] for k,z in models.items()])
for title,i in [('Early',np.arange(1500)),('Late',np.arange(1500,3000))]:
    rows=[]
    for name,z in models.items():
        top=i[np.argsort(-z[blind[i]])[:25]]
        row=[name,keep[top].sum()]
        for key in ['relief treatment','symmetry']:
            m=ops[key]
            k=i[keep[i]]
            p=expit(z[blind])
            row.extend([m[top].sum(),round(100*(p[k[m[k]]].mean()-p[k[~m[k]]].mean()),2)])
        rows.append(row)
    print(title,rows)
    html+=f'<h2>{title} archive</h2><p>Top counts are out of 25. Gaps are mean score differences in percentage points within human keepers.</p>'+table(['Model','Hits','Paint','Gap','Symmetry','Gap'],rows)
(out.parent/(out.name+'.html')).write_text(html+'</html>')
attach(out,models,primary)
