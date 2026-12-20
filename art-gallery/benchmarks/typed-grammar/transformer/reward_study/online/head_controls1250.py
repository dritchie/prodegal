"""Does adding nine challenges change predictions on the tenth?"""
from head_comparison1250 import *
folder=Path('../../../../dist/graph-training/rloo/headstudy1250')
data=read(folder/'data.json')
z=np.load(D/'features.npz')
def unit(x):
    x=x.astype(float)
    return x/np.linalg.norm(x,axis=1,keepdims=True)
sig=unit(z['SigLIP2'][:,1])
pool=unit(z['SigLIP2'][:,0])
def check(name,x,reg):
    r=data['results'][name]
    keep=~np.isin(which,challenge)
    before=[]
    for i,g in enumerate(challenge):
        u=linear(x,masks[11+i]&keep,reg,np.zeros(x.shape[1]))
        for gg,k,j in q:
            if gg!=g:continue
            v=read(Path('../../../../dist/graph-training/rloo/online-keeper1250/results.json'))['rows'][g-300]
            if v['tiers'][k%4]!=v['tiers'][j%4]:before.append((x[k]-x[j])@u)
    after=np.array(r['pairs'])[:,2]
    before=np.array(before)
    r['control']=dict(before=int((before>0).sum()),after=int((after>0).sum()),improved=int((after>before).sum()))
    print(name,r['control'],flush=True)
for name,x,reg in [('TIPS-0.125',X,.125),('SigLIP2-pooled-0.005',pool,.005),('SigLIP2-mean-0.125',sig,.125),('TIPS+SigLIP2-0.125',np.hstack([X,sig])/np.sqrt(2),.125),('DINOv2-pooled-0.125',unit(z['DINOv2'][:,0]),.125)]:
    check(name,x,reg)
def acc(name):
    s=np.load(D/(name+'.npy'))[1+fold[:,None],A]-np.load(D/(name+'.npy'))[1+fold[:,None],B]
    return ((s>0)&(Y==1)).sum(1)
diff=(acc('TIPS+SigLIP2-0.125')-acc('TIPS-0.125'))[ordinary]
den=(Y[ordinary]==1).sum(1)
ix=np.random.default_rng(123).integers(len(diff),size=(10000,len(diff)))
print('paired ordinary set interval',np.quantile(diff[ix].sum(1)/den[ix].sum(1),[.025,.975]))
(folder/'data.json').write_text(json.dumps(data,allow_nan=False))
