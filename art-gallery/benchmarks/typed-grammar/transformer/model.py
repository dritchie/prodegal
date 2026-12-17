"""Small causal graph transformer with tied embeddings and rotary positions."""
import math
import torch
from torch import nn
import torch.nn.functional as F

CONFIG=dict(vocab=2048,width=384,layers=8,heads=6,context=2560)

class Block(nn.Module):
    def __init__(self,d,h):
        super().__init__()
        self.h=h
        self.ln=nn.LayerNorm(d)
        self.qkv=nn.Linear(d,3*d,bias=False)
        self.proj=nn.Linear(d,d,bias=False)
        self.ff=nn.Sequential(nn.LayerNorm(d),nn.Linear(d,4*d,bias=False),
                              nn.GELU(approximate='tanh'),nn.Linear(4*d,d,bias=False))

    def forward(self,x,c,s,cache,start):
        b,t,d=x.shape
        q,k,v=self.qkv(self.ln(x)).reshape(b,t,3,self.h,d//self.h).unbind(2)
        def rotate(z):
            a,b=z.chunk(2,-1)
            return torch.cat((a*c-b*s,b*c+a*s),dim=-1).transpose(1,2)
        q,k,v=rotate(q),rotate(k),v.transpose(1,2)
        if cache is not None:
            assert t==1
            cache[0][:,:,start:start+t]=k
            cache[1][:,:,start:start+t]=v
            k,v=cache[0][:,:,:start+t],cache[1][:,:,:start+t]
        a=F.scaled_dot_product_attention(q,k,v,is_causal=cache is None)
        x=x+self.proj(a.transpose(1,2).reshape(b,t,d))
        return x+self.ff(x)

class Model(nn.Module):
    def __init__(self,vocab,width,layers,heads,context):
        super().__init__()
        self.embed=nn.Embedding(vocab,width)
        self.blocks=nn.ModuleList(Block(width,heads) for _ in range(layers))
        self.final=nn.LayerNorm(width)
        theta=torch.outer(torch.arange(context),10000**(-torch.arange(0,width//heads,2).float()/(width//heads)))
        self.register_buffer('c',theta.cos()[None,:,None,:],persistent=False)
        self.register_buffer('s',theta.sin()[None,:,None,:],persistent=False)
        for name,p in self.named_parameters():
            if p.ndim>1:
                nn.init.normal_(p,std=0.02/(math.sqrt(2*layers) if name.endswith(('proj.weight','ff.3.weight')) else 1))

    def forward(self,idx,cache=None,start=0):
        x=self.embed(idx)
        if x.is_cuda:x=x.bfloat16()
        end=start+x.size(1)
        assert end<=self.c.size(1)
        c=self.c[:,start:end].to(x.dtype)
        s=self.s[:,start:end].to(x.dtype)
        for i,layer in enumerate(self.blocks):
            x=layer(x,c,s,None if cache is None else cache[i],start)
        return F.linear(self.final(x),self.embed.weight)
