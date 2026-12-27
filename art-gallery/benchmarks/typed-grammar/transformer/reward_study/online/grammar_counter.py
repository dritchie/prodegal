"""One numeric intervention per eligible graph, with suffix held fixed. Diagnostic only."""
from grammar_variance_trace import *
from grammar_dino import DinoDPP
from grammar_patches import tips,sig,mid
from PIL import Image
sys.path.insert(0,str(Path('../../../../renderer').resolve()))
from renderer import Renderer
schema=json.loads((root/'schema.json').read_bytes())
vocab=schema['vocab']
traces=sum([json.load(gzip.open(d/f'{j}.gz')) for j in range(4)],[])
rows=json.load(open(src/'draws.json'))
model=load9()
rng=np.random.default_rng(814)
torch.manual_seed(824)
variants=[];indices=[]
with bridge() as js,torch.no_grad(),torch.autocast('cuda',dtype=torch.bfloat16):
    for start in range(0,256,32):
        batch=traces[start:start+32]
        replacements=[]
        for trace in batch:
            candidate=[j for j,(tok,_,_) in enumerate(trace) if tok==2]
            if not candidate:
                replacements.append((-1,None));continue
            j=int(rng.choice(candidate))
            t=torch.tensor([[1]+[r[0] for r in trace[:j]]],device='cuda')
            u=torch.tensor([[0.]+[r[1] for r in trace[:j]]],device='cuda')
            z=model.readout(model.hidden(t,u)[:,-1])
            replacements.append((j,sample_mix(z).item()))
        st=ask(js,dict(init=64,byte=False,vocab=vocab,keys=schema['keys']))
        done=[None]*64
        for j in range(max(map(len,batch))+1):
            actions=[]
            for k,r in enumerate(st):
                i=k%32
                if r is None or isinstance(r,dict) and 'k' not in r:
                    if r is not None:done[k]=r
                    actions.append(None);continue
                tok,val,_=batch[i][j]
                if tok==2:
                    if k>=32 and replacements[i][0]==j:val=replacements[i][1]
                    actions.append(physical(val,schema['stats'][r['k']]))
                else:actions.append(vocab[tok])
            st=ask(js,dict(actions=actions))
        for i,(j,_) in enumerate(replacements):
            assert done[i]['g']==rows[start+i]['g']
            if j>=0 and 'g' in done[i+32]:
                indices.append(start+i);variants.append(done[i+32]['g'])
print('variants',len(indices))
m=np.load('active3/combo_moe10-0.npz')
def quality(x):
    h=x-m['center'];z=np.c_[h@m['basis'],np.ones(len(h))]*.15
    xx=np.c_[h,np.full(len(h),.1)]
    logits=[]
    for u in m['params']:
        n=xx.shape[1];g,e=u[n:].reshape(2,17,4)
        p=z@g;p=np.exp(p-p.max(1,keepdims=True));p/=p.sum(1,keepdims=True)
        logits.append(xx@u[:n]+(p*(z@e)).sum(1))
    return 1/(1+np.exp(-np.mean(logits,0)))
net=DinoDPP('.')
with Renderer('cuda',microbatch=8,cpu_workers=4,resolution=900) as renderer,torch.inference_mode():
    for j in range(0,len(indices),8):
        path=d/f'cf{j}.npz'
        if path.exists():continue
        pixels,_=renderer.render(variants[j:j+8])
        ims=[Image.fromarray(x) for x in pixels.permute(0,2,3,1).cpu().numpy()]
        ids=indices[j:j+8]
        dif=[np.abs(np.asarray(im,dtype=float)-np.asarray(Image.open(src/rows[i]['image']))).mean()/255 for im,i in zip(ims,ids)]
        parts=[]
        for size in [448,224]:
            arr=np.stack([np.asarray(im.resize((size,size),Image.Resampling.BILINEAR)) for im in ims])
            u=torch.from_numpy(arr).cuda().float().permute(0,3,1,2)/255
            mid.clear()
            v=tips(u)[2] if size==448 else sig(u*2-1).last_hidden_state
            parts.append(torch.stack([F.normalize(v.mean(1),dim=1),*mid],1))
        x=(torch.cat(parts,2).flatten(1)/math.sqrt(2)/math.sqrt(5)).cpu().numpy()
        np.savez(path,ids=ids,q=quality(x),feat=net.encode(ims),diff=dif)
        print(j,time.ctime())
