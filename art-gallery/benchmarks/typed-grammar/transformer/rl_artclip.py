"""Frozen ArtiCLIP. Same scale, unprojected visual features and head as quant/measure.py."""
import hashlib
from pathlib import Path
import torch
import numpy as np
import torch.nn.functional as F

weights=Path('models/quant-artclip/artclip-score.pth')
assert hashlib.sha256(weights.read_bytes()).hexdigest()=='840f22f158633891ac53a7a5900dd00616aae06ce59cf02b7464115ae89e4fff'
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
    return score.flatten().cpu()
