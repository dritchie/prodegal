"""Fixed three-kernel credit for triple9. Reference features never follow the policy."""
import numpy as np
import torch
from dpp_reward import credit

weights=(.50,.35,.15)

class Triple:
    def __init__(self,dino,ref,vocab,hidden,saturated=False):
        self.saturated=saturated
        self.weights=(1/3,)*3 if saturated else weights
        self.ref,self.hidden=ref,hidden
        self.op=torch.tensor([k.startswith('op/') for k in vocab],device='cuda')
        self.early=None
        def capture(module,args,output):
            h=output if isinstance(output,torch.Tensor) else output[0]
            self.early.append(h[:,1:].mean(1).cpu().numpy())
        dino.model.encoder.layer[3].register_forward_hook(capture)
        def center(k):
            a=np.concatenate([np.load(f'kernel-replay-v1/0-{j}.npz')[k] for j in range(4)]).astype(float)
            return (a/np.linalg.norm(a,axis=1,keepdims=True)).mean(0)
        self.centers=[dino.center,center('early'),center('graph')]

    @torch.inference_mode()
    def graph(self,traces,ix):
        result={}
        order=sorted(ix,key=lambda i:len(traces[i]))
        for offset in range(0,len(ix),8):
            ids=order[offset:offset+8]
            t=np.zeros((len(ids),1+len(traces[ids[-1]])),dtype=np.int64)
            u=np.zeros_like(t,dtype=np.float32)
            t[:,0]=1
            for i,k in enumerate(ids):
                for j,(token,value,_) in enumerate(traces[k],1):
                    t[i,j]=token
                    u[i,j]=value
            t=torch.as_tensor(t,device='cuda')
            with torch.autocast('cuda',dtype=torch.bfloat16):
                h=self.hidden(self.ref,t,torch.as_tensor(u,device='cuda')).float()
            mask=self.op[t]
            pooled=((h*mask.unsqueeze(-1)).sum(1)/mask.sum(1,keepdim=True)).cpu().numpy()
            result.update(zip(ids,pooled))
        return np.stack([result[k] for k in ix])

    def compute(self,q,x,nodes,scale,traces,ix):
        self.features=[x,np.concatenate(self.early),self.graph(traces,ix)]
        assert all(len(a)==len(q) and np.isfinite(a).all() for a in self.features)
        if self.saturated:
            # Match previous standalone utility at p=.25, invert credit's log link.
            utility=.4*np.log(3.5)*np.expm1(-np.asarray(q,dtype=float)/.125)/np.expm1(-.25/.125)
            q=.1*np.expm1(utility/.4)
        parts=[credit(q,a,nodes,scale,center=c) for a,c in zip(self.features,self.centers)]
        values=tuple(sum(w*v for w,v in zip(self.weights,vs)) for vs in zip(*parts))
        np.testing.assert_allclose(values[0],scale*values[2]-values[3],atol=1e-7)
        return values
