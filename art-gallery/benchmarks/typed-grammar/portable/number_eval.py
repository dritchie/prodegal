"""Constrained rollouts and held-out reconstruction checks. Count every failed draw."""
from number_probe import *
import contextlib
from collections import Counter
def ask(proc,row):
    proc.stdin.write(json.dumps(row,separators=(',',':'),allow_nan=False)+'\n')
    proc.stdin.flush()
    return json.loads(proc.stdout.readline())

@contextlib.contextmanager
def bridge():
    with subprocess.Popen(['node',here/'numbers.mjs'],text=True,stdin=-1,stdout=-1) as js:
        try:yield js
        finally:js.stdin.close()

@torch.inference_mode()
def generate(model,d,js,n,limit):
    dev=model.embed.weight.device
    w=model.embed.embedding_dim
    heads=model.blocks[0].h
    dtype=torch.bfloat16 if dev.type=='cuda' else torch.float32
    cache=[tuple(torch.empty(n,heads,limit,w//heads,dtype=dtype,device=dev) for _ in range(2)) for _ in model.blocks]
    v=d.vocab
    states=ask(js,dict(init=n,byte=model.mode=='byte',vocab=v,keys=d.schema['keys']))
    x=[1]*n;u=[0.]*n;rows=[None]*n
    for t in range(limit):
        mask=np.full((n,len(v)),-np.inf,dtype=np.float32)
        fields=[]
        for i,r in enumerate(states):
            if isinstance(r,list):mask[i,r]=0
            else:
                mask[i,0]=0
                if r and 'k' in r:fields.append(i)
                elif r:rows[i]=dict(r,length=t)
        if all(r is not None for r in rows):break
        h=model.hidden(torch.tensor(x,device=dev)[:,None],torch.tensor(u,device=dev)[:,None],cache,t)[:,0]
        logits=model.scores(h)+torch.from_numpy(mask).to(dev)
        x=logits.softmax(-1).multinomial(1).flatten().tolist()
        actions=[v[k] for k in x];u=[0.]*n
        if fields:
            z=model.readout(h[fields])
            if model.mode=='mixture':a=sample_mix(z)
            else:a=(numeric_log(model.mode,z).exp().multinomial(1).flatten()+.5)/256
            for i,val in zip(fields,a.tolist()):
                x[i]=2;u[i]=val
                actions[i]=physical(val,d.schema['stats'][states[i]['k']])
        states=ask(js,dict(actions=actions))
    for i,r in enumerate(states):
        if rows[i] is None:
            rows[i]=dict(r,length=limit) if isinstance(r,dict) and 'k' not in r else dict(error='context',length=limit)
    return rows

def pairs(data,n):
    ids={s:i for i,s in enumerate(data.schema['keys'])}
    out=[]
    with bridge() as js:
        for line in gzip.open(data.root/'raw.gz','rt'):
            split,i,a=json.loads(line)
            if split!=2:continue
            exact=[];quant=[]
            for t in a:
                if isinstance(t,str):exact.append(t);quant.append(t);continue
                k,x,l,h,b=t
                exact.extend('byte/'+str(j) for j in b)
                if k not in ids:break
                s=data.schema['stats'][ids[k]]
                y=physical((min(255,int(unit(x,s)*256))+.5)/256,s)
                quant.extend('byte/'+str(j) for j in rank(y).to_bytes(len(b),'big'))
            else:
                out.extend([dict(ask(js,dict(tokens=tokens)),id=i) for tokens in [exact,quant]])
            if len(out)>=2*n:break
    return out

def pixels(rows,folder):
    # Isolate renderer exceptions. Retry only to isolate the offending graph.
    import io
    from PIL import Image
    def render(index):
        try:
            raw=subprocess.run([sys.executable,here/'number_pixels.py'],input=json.dumps([rows[i]['g'] for i in index]).encode(),
                               stdout=-1,stderr=-1,timeout=100,check=True).stdout
            x=np.frombuffer(raw,dtype=np.uint8).reshape(len(index),192,192,3)
        except (ValueError,subprocess.SubprocessError) as e:
            if len(index)==1:rows[index[0]]['error']=type(e).__name__;return
            k=len(index)//2
            render(index[:k]);render(index[k:]);return
        for i,im in zip(index,x):
            record=rows[i]
            record['solid']=bool((im==im[0,0]).all())
            record['image']=str(i)+'.png'
            Image.fromarray(im).save(folder/record['image'])
    selected=[i for i,r in enumerate(rows) if 'g' in r]
    for j in range(0,len(selected),32):render(selected[j:j+32])
    save(folder/'draws.json',rows)
    return rows

def metrics(rows,folder,paired=False):
    from PIL import Image
    x={i:np.asarray(Image.open(folder/r['image']),dtype=np.float32) for i,r in enumerate(rows) if 'image' in r}
    result=dict(n=len(rows),compiled=sum('g' in r for r in rows),rendered=len(x),solid=sum(r.get('solid',False) for r in rows),
                failure_counts=dict(Counter(r.get('error','').split(':')[0][:40] for r in rows if 'error' in r)))
    if paired:
        errs=[float(np.abs(x[i]-x[i+1]).mean()) for i in range(0,len(rows),2) if i in x and i+1 in x]
        result.update(pairs=len(errs),mae_quantiles=np.quantile(errs,[.5,.9,.99,1]).tolist() if errs else [],
                      reference_rendered=sum(i%2==0 for i in x),quantized_rendered=sum(i%2 for i in x))
    else:
        result['ops']=dict(Counter(k for r in rows for k in r.get('ops',[])))
    if len(x)>1:
        a=np.stack(list(x.values()))/255
        z=a.reshape(len(x),12,16,12,16,3).mean(axis=(2,4)).reshape(len(x),-1)
        dist=np.sqrt(np.maximum(0,((z*z).sum(1)[:,None]+(z*z).sum(1)[None]-2*z@z.T)/z.shape[1]))
        np.fill_diagonal(dist,np.inf)
        result.update(nearest_thumbnail_rms=float(dist.min(1).mean()),mean_contrast=float(a.mean(3).std((1,2)).mean()),
                      mean_chroma=float(np.ptp(a,axis=3).mean()),mean_edge=float(abs(np.diff(a,axis=2)).mean()))
    return result
def evaluate(root,n=256):
    data=Data(root)
    folder=root/'paired';folder.mkdir(exist_ok=True)
    if not (folder/'result.json').exists():
        rows=pixels(pairs(data,n),folder)
        save(folder/'result.json',metrics(rows,folder,True))
    for mode in modes:
        d=root/mode
        if (d/'result.json').exists():continue
        model=Network(mode,**data.config).cuda().eval()
        model.load_state_dict(torch.load(d/'best.pt',weights_only=True,map_location='cpu')['model'])
        torch.manual_seed(1586)
        rows=[]
        with bridge() as js,torch.autocast('cuda',dtype=torch.bfloat16):
            start=time.monotonic()
            for j in range(0,n,16):
                rows.extend(generate(model,data,js,16,data.config['context']))
                print(mode,len(rows),flush=True)
            seconds=time.monotonic()-start
        stats=metrics(pixels(rows,d),d)
        stats.update(decode_seconds=seconds,graphs_sec=n/seconds,mean_length=float(np.mean([r['length'] for r in rows])))
        with torch.autocast('cuda',dtype=torch.bfloat16,cache_enabled=False):stats['probe']=probe(model,data)
        save(d/'result.json',stats)
    save(root/'complete.json',dict(draws_per_model=n))
if __name__=='__main__':evaluate(Path('training/numbers'))
