"""Run in a new experiment directory under runs, with the RLOO source on PYTHONPATH."""
from pathlib import Path
import sys, json, time, torch, numpy as np
from PIL import Image
from rl_policy import load,sample
from rl_rewards import Scorer
out=Path(sys.argv[1])
base=Path('runs/rloo.rWm79o')
# Reuse the exact adapter inference code without executing the trainer.
src=(out/'adapters.py').read_text()
exec(src[:src.index('z=zipfile')] + src[src.index('v,d='):src.index('n=len(z.namelist())')])
weights=np.load(out/'art.npz')
aq,bq,av,bv,delta=[torch.from_numpy(weights[k]).cuda() for k in ['aq','bq','av','bv','delta']]
def score(imgs):
    res,h,q,k,val,features,raw=cache(imgs)
    vec=finish(res,q+F.linear(F.linear(h[:,:1],aq),bq),k,val+F.linear(F.linear(h,av),bv))
    adapted.extend((F.linear(vec,art.w+delta,art.b).flatten()*10).tolist())
    return raw
model,cfg,vocab=load()
sc=Scorer()
sc.artclip=score
proto=np.load(next((base/'styles').glob('*.npz')))
text=proto['text'].mean(1)
text/=np.linalg.norm(text,axis=1,keepdims=True)
params=np.load(out/'heads.npz')
try:
    for phase,file in enumerate([None,'policy-100.pt','policy-500.pt','overnight/latest.pt']):
        step=0
        if file:
            state=torch.load(base/file,map_location='cpu',weights_only=True)
            model.load_state_dict(state['model'])
            step=state['step']
            assert step==[0,100,500][phase] if phase<3 else step>500
        total=0
        for j in range(60):
            path=out/f'{phase}-{j:02}.json'
            if not path.exists():
                torch.manual_seed(421700+phase*100+j)
                ids=sample(model,cfg,vocab,128)
                adapted=[]
                rows,valid,x,pix=sc.score(ids,8000000+(phase*100+j)*128)
                x=x.numpy().astype(float)
                y=(x-params['mu'])/params['scale']
                scores=np.stack([x@params['linear'],np.tanh(y@params['W']+params['bias'])@params['v'],adapted],1)
                p=np.exp((x@text.T)*float(proto['scale']))
                p/=p.sum(1,keepdims=True)
                assert np.isfinite(scores).all()
                records=[]
                for l,i in enumerate(valid):
                    if total+len(records)>=5000:break
                    name=f'{phase}-{j:02}-{i}'
                    Image.fromarray(pix[i]).save(out/(name+'.webp'),lossless=True,method=0)
                    records.append(dict(id=name,step=step,n=rows[i]['nodes'],dead=rows[i]['deadNodes'],s=[rows[i]['artclip'],*scores[l]],p=p[l].tolist(),ids=ids[i]))
                np.save(out/path.with_suffix('.npy').name,x[:len(records)].astype('f'))
                path.with_suffix('.tmp').write_text(json.dumps(records,allow_nan=False))
                path.with_suffix('.tmp').replace(path)
            total+=len(json.loads(path.read_text()))
            print(time.strftime('%T'),phase,step,total,flush=True)
            if total==5000:break
        assert total==5000
finally:sc.close()
