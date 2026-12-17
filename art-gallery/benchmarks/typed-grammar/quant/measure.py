"""Run from ~/prodegal. Uses the original unprojected ArtCLIP visual features."""
import os,time,subprocess,json,gzip,hashlib
from pathlib import Path
import torch, numpy as np
import torch.nn.functional as F
from PIL import Image
from tokenizers import Tokenizer
os.environ['TOKENIZERS_PARALLELISM']='false'
torch.set_num_threads(1)
root=Path('runs/quant-v1')
dest=root/'review'
dest.mkdir(exist_ok=True)
weights=Path('models/quant-artclip/artclip-score.pth')
assert hashlib.sha256(weights.read_bytes()).hexdigest()=='840f22f158633891ac53a7a5900dd00616aae06ce59cf02b7464115ae89e4fff'
def check_gpu():
    values=subprocess.check_output(['nvidia-smi','--query-gpu=power.limit,temperature.gpu','--format=csv,noheader,nounits'],text=True,timeout=8).strip().split(',')
    if len(values)!=2 or float(values[0])!=200 or float(values[1])>=80:
        raise RuntimeError(values)
check_gpu()
state=torch.load(weights,map_location='cpu',weights_only=True)
v={k.removeprefix('aesclip.visual.'):x.cuda() for k,x in state.items() if k.startswith('aesclip.visual.')}
w=state['mlp.0.weight'].cuda()
b=state['mlp.0.bias'].cuda()
del state
width=v['conv1.weight'].shape[0]
patch=v['conv1.weight'].shape[-1]
layers=len({k.split('.')[2] for k in v if k.startswith('transformer.resblocks.')})
def norm(x,key):
    return F.layer_norm(x,(width,),v[key+'.weight'],v[key+'.bias'])
def linear(x,key):
    return F.linear(x,v[key+'.weight'],v[key+'.bias'])
@torch.inference_mode()
def features(batch):
    x=torch.from_numpy(np.stack(batch)).cuda().permute(0,3,1,2).float()/255
    x=(x-x.new_tensor([.48145466,.4578275,.40821073])[None,:,None,None])/x.new_tensor([.26862954,.26130258,.27577711])[None,:,None,None]
    x=F.conv2d(x,v['conv1.weight'],stride=patch).flatten(2).transpose(1,2)
    x=norm(torch.cat([v['class_embedding'].expand(len(x),1,width),x],1)+v['positional_embedding'],'ln_pre')
    for i in range(layers):
        key=f'transformer.resblocks.{i}.'
        y=norm(x,key+'ln_1')
        att=key+'attn.'
        y=F.linear(y,v[att+'in_proj_weight'],v[att+'in_proj_bias'])
        q,k,t=y.view(len(x),x.size(1),3,width//64,64).permute(2,0,3,1,4)
        y=F.scaled_dot_product_attention(q,k,t).transpose(1,2).reshape_as(x)
        x=x+linear(y,att+'out_proj')
        z=linear(norm(x,key+'ln_2'),key+'mlp.c_fc')
        x=x+linear(z*torch.sigmoid(z*1.702),key+'mlp.c_proj')
    y=norm(x[:,0],'ln_post')
    score=F.linear(y,w,b)*10
    axis=F.normalize(w)
    return score.flatten().cpu().numpy(),F.normalize(y-(y@axis.T)@axis).cpu().numpy()
tok=Tokenizer.from_file('models/Qwen3.5-0.8B/tokenizer.json')
tok.no_padding();tok.no_truncation()
def nt(s):return len(tok.encode(s,add_special_tokens=False).ids)
print('single-token bins',sum(nt(str(i))==1 for i in range(1000)),flush=True)
def stats(rgb,emb):
    a=rgb.astype('float32')/255
    lum=a@np.array([.2126,.7152,.0722],dtype='float32')
    blocks=lum.reshape(5,24,8,24,8).transpose(0,1,3,2,4).reshape(5,-1,64)
    m=blocks.mean(-1)
    dif=blocks-m[:,:,None]
    var=np.mean(dif*dif,-1)
    cov=np.mean(dif*dif[0],-1)
    ssim=np.mean((2*m[0]*m+.01**2)*(2*cov+.03**2)/((m[0]**2+m*m+.01**2)*(var[0]+var+.03**2)),1)
    return dict(ssim=ssim,mae=np.abs(a-a[0]).mean((1,2,3)),cos=emb@emb[0],contrast=lum.std((1,2)),light=lum.mean((1,2)))
def batch(ids):
    images=[];rows=[]
    for i in ids:
        path=root/str(i)
        meta=json.loads(path.with_suffix('.json').read_text())
        rgb=np.frombuffer(gzip.decompress(path.with_suffix('.rgb.gz').read_bytes()),dtype=np.uint8).reshape(5,192,192,3)
        codes=gzip.decompress(path.with_suffix('.txt.gz').read_bytes()).decode().split('\n\n')
        for im in rgb:
            images.append(np.asarray(Image.fromarray(im).resize((224,224),Image.Resampling.BICUBIC)))
        meta['tokens']=[nt(s) for s in codes]
        rows.append((meta,rgb))
    check_gpu()
    scores,emb=features(images)
    for j,(meta,rgb) in enumerate(rows):
        idx=meta['i']
        vec=emb[j*5:j*5+5]
        metrics=stats(rgb,vec)
        metrics['score']=scores[j*5:j*5+5]
        for k,a in metrics.items():meta[k]=[round(float(n),6) for n in a]
        Image.fromarray(np.concatenate(rgb,axis=1)).save(dest/f'{idx}.webp',quality=95,method=3)
        np.save(root/f'{idx}.npy',vec)
        (root/f'{idx}.metrics').write_text(json.dumps(meta,allow_nan=False))
pending=set(range(1000))
start=time.monotonic()
while pending:
    ready=[i for i in sorted(pending) if (root/f'{i}.json').exists()]
    if not ready:
        if time.monotonic()-start>5400:raise TimeoutError()
        time.sleep(5);continue
    work=[i for i in ready if not (root/f'{i}.metrics').exists()]
    for pos in range(0,len(work),5):batch(work[pos:pos+5])
    pending.difference_update(ready)
    print(1000-len(pending),'scored',flush=True)
