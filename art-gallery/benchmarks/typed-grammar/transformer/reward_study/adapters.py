"""Read the anonymous image bundle on stdin. No checkpoint writes on Endymion."""
import io,json,zipfile,sys
import numpy as np
import torch
import torch.nn.functional as F
from PIL import Image
import rl_artclip as art

torch.set_num_threads(2)
torch.manual_seed(811)
z=zipfile.ZipFile(io.BytesIO(sys.stdin.buffer.read()))
splits=json.loads(z.read('fit'))
v,d=art.v,art.width
last=f'transformer.resblocks.{art.layers-1}.'
att=last+'attn.'
def heads(t):
    return t.reshape(len(t),-1,d//64,64).transpose(1,2)
def finish(res,q,k,val):
    a=F.scaled_dot_product_attention(heads(q),heads(k),heads(val)).reshape(-1,d)
    x=res+art.linear(a,att+'out_proj')
    h=art.linear(art.norm(x,last+'ln_2'),last+'mlp.c_fc')
    return art.norm(x+art.linear(h*torch.sigmoid(h*1.702),last+'mlp.c_proj'),'ln_post')
@torch.no_grad()
def cache(batch):
    # Capture the inputs to the final residual block from the frozen scorer.
    captured={}
    def tap(x,key):
        if key==last+'ln_1':captured['res']=x[:,0].clone()
        y=norm(x,key)
        if key==last+'ln_1':captured['y']=y
        if key=='ln_post':captured['feature']=y
        return y
    norm=art.norm
    art.norm=tap
    try:score=art.features(batch)
    finally:art.norm=norm
    y=captured['y']
    q,k,val=F.linear(y,v[att+'in_proj_weight'],v[att+'in_proj_bias']).chunk(3,2)
    q=q[:,:1].contiguous()
    res=captured['res']
    base=finish(res,q,k,val)
    assert (base-captured['feature']).abs().max()<.002
    return [res,y,q,k.contiguous(),val.contiguous(),captured['feature'],score]
n=len(z.namelist())-1
parts=[]
for start in range(0,n,12):
    imgs=[Image.open(io.BytesIO(z.read(str(j)))).convert('RGB') for j in range(start,min(start+12,n))]
    parts.append(cache([np.asarray(im.resize((224,224),Image.Resampling.BICUBIC)) for im in imgs]))
res,y,q,k,val,features,scores=[torch.cat(t) for t in zip(*parts)]
del parts
out=dict(features=features.cpu().numpy(),scores=scores.numpy())
print(n,d,art.layers,file=sys.stderr)
for run,edges in enumerate(splits):
    torch.manual_seed(42)
    rank=4
    aq,bq,av,bv,delta=[torch.nn.Parameter(t) for t in (
        torch.randn(rank,d,device='cuda')/d**.5,torch.zeros(d,rank,device='cuda'),
        torch.randn(rank,d,device='cuda')/d**.5,torch.zeros(d,rank,device='cuda'),torch.zeros_like(art.w))]
    def predict(i):
        h=y[i]
        query=q[i]+F.linear(F.linear(h[:,:1],aq),bq)
        value=val[i]+F.linear(F.linear(h,av),bv)
        vec=finish(res[i],query,k[i],value)
        return F.linear(vec,art.w+delta,art.b).flatten()*10
    opt=torch.optim.AdamW([aq,bq,av,bv,delta],lr=.0004,weight_decay=.01)
    groups=torch.tensor(edges,device='cuda').reshape(-1,5,2)
    idx=groups.unique()
    mu=scores[idx.cpu()].mean().item()
    scale=scores[idx.cpu()].std().item()
    for epoch in range(8):
        for batch in torch.randperm(len(groups),device='cuda').split(12):
            pair=groups[batch].reshape(-1,2)
            sub,rev=pair.unique(return_inverse=True)
            pred=predict(sub)
            win,lose=pred[rev].unbind(1)
            loss=F.softplus((lose-win)/scale).mean()
            opt.zero_grad()
            loss.backward()
            torch.nn.utils.clip_grad_norm_(opt.param_groups[0]['params'],1.)
            opt.step()
    with torch.no_grad():
        out[f'pred{run}']=torch.cat([predict(i) for i in torch.arange(n,device='cuda').split(32)]).cpu().numpy()
        if run==0:
            for key,t in zip(('aq','bq','av','bv','delta'),(aq,bq,av,bv,delta)):out[key]=t.cpu().numpy()
    print('fit',run,file=sys.stderr)
buf=io.BytesIO()
np.savez_compressed(buf,**out)
sys.stdout.buffer.write(buf.getvalue())
