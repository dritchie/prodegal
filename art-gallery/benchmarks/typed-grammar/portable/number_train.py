"""Matched graph batches. Pick epochs on structural validation NLL only."""
from number_data import *
import torch,time,math
from torch import nn
from torch.nn import functional as F
sys.path.insert(0,str(here.parent/'transformer'))
from model import Model,CONFIG
modes=['byte','bins','fourier','mixture']
def logmix(z):
    w,m,s=z.float().reshape(-1,3,8).unbind(1)
    return w.softmax(-1),m.sigmoid(),s.clamp(-8,3).exp()*.15+.0001
def sample_mix(z):
    w,m,s=logmix(z)
    i=w.multinomial(1)
    m=m.gather(1,i);s=s.gather(1,i)
    a=(-m/s).sigmoid();b=((1-m)/s).sigmoid()
    return (m+s*torch.logit(a+torch.rand_like(a)*(b-a),eps=1e-7)).flatten().clamp(0,1)
def numeric_log(mode,z,x=None):
    z=z.float()
    if mode=='bins':return z.log_softmax(-1)
    if mode=='fourier':
        # Degree 16 trigonometric density evaluated on 256 bins.
        re,im=z.chunk(2,-1)
        mass=torch.fft.fft(torch.complex(re,im),n=256).abs().square()+1e-6
        return mass.log()-mass.sum(-1,keepdim=True).log()
    w,m,s=logmix(z)
    a=(-m/s).sigmoid();b=((1-m)/s).sigmoid()
    if x is not None:
        t=(x[:,None]-m)/s
        return torch.logsumexp(w.log()+F.logsigmoid(t)+F.logsigmoid(-t)-s.log()-(b-a).log(),1)
    edge=torch.linspace(0,1,257,device=z.device)
    return (((edge[None,:,None]-m[:,None])/s[:,None]).sigmoid().diff(dim=1)*(w/(b-a))[:,None]).sum(-1).clamp_min(1e-16).log()
def bucket(x):return (x*256).long().clamp(0,255)

class Network(Model):
    def __init__(self,mode,**config):
        super().__init__(**config)
        self.mode=mode
        if mode!='byte':
            self.readout=nn.Linear(config['width'],dict(bins=256,fourier=34,mixture=24)[mode])
            self.scalar=nn.Linear(17,config['width'],bias=False)
            self.register_buffer('omega',math.pi*torch.arange(1,9,dtype=torch.float))
    def hidden(self,t,u,cache=None,start=0):
        x=self.embed(t)
        if self.mode!='byte':
            if self.mode!='mixture':u=(bucket(u)+.5)/256
            phase=u[...,None]*self.omega
            features=torch.cat([u[...,None]*2-1,phase.sin(),phase.cos()],-1)
            x=x+.05*self.scalar(features)*(t==2)[...,None]
        if x.is_cuda:x=x.bfloat16()
        stop=start+x.shape[1]
        c,s=self.c[:,start:stop].to(x.dtype),self.s[:,start:stop].to(x.dtype)
        for j,layer in enumerate(self.blocks):x=layer(x,c,s,None if cache is None else cache[j],start)
        return self.final(x)
    def scores(self,h):return F.linear(h,self.embed.weight).float()
class Data:
    def __init__(self,root,compact=False):
        self.root=root
        self.schema=json.loads((root/'schema.json').read_text())
        self.index=np.array(json.loads((root/'index.json').read_text()))
        self.vocab=self.schema['vocab']
        self.op=np.array([s.startswith('op/') for s in self.vocab])
        self.seq=[None if compact and k=='byte' else np.fromfile(root/(k+'.bin'),d) for k,d in [('byte','<i4'),('short','<i4'),('values','<f4')]]
        self.config=dict(CONFIG,vocab=len(self.vocab),context=max(2560,int(self.index[:,5 if compact else 3].max())))
    def batches(self,split,epoch):
        rng=np.random.default_rng(5301+epoch)
        i=rng.permutation(np.where(self.index[:,0]==split)[0])
        i=i[np.argsort(self.index[i,3],kind='stable')]
        groups=[i[j:j+32] for j in range(0,len(i),32)]
        rng.shuffle(groups)
        return groups
    def tensors(self,indices,byte,device):
        col=2 if byte else 4
        lengths=self.index[indices,col+1]
        k=np.arange(lengths.max())
        ids=self.index[indices,col,None]+k
        ids[k>=lengths[:,None]]=0
        t=self.seq[0 if byte else 1][ids]
        t[k>=lengths[:,None]]=0
        u=np.zeros_like(t,dtype=np.float32) if byte else self.seq[2][ids]
        return torch.from_numpy(t).long().to(device),torch.from_numpy(u).to(device)

def run(model,data,split,epoch,opt=None,step=0,total=1,offset=0,previous=None,callback=None):
    train=opt is not None
    model.train(train)
    device=model.embed.weight.device
    op=torch.from_numpy(data.op).to(device)
    byte=model.mode=='byte'
    sums=torch.zeros(9,dtype=torch.float64,device=device)
    if device.type=='cuda':torch.cuda.synchronize()
    start=time.monotonic()
    if previous:
        sums.copy_(torch.tensor(previous['sums'],device=device,dtype=sums.dtype))
        start-=previous['elapsed']
    for batch,group in enumerate(data.batches(split,epoch)[offset:],offset+1):
        if train:
            opt.zero_grad(set_to_none=True)
            step+=1
            for g in opt.param_groups:g['lr']=.0005*min(1,step/100)*(.2+.8*math.cos(min(step,total)/total*math.pi/2)**2)
        col=3 if byte else 5
        denom=int(data.index[group,col].sum()-len(group))
        chunk=max(1,16384//data.index[group,col].max())
        for j in range(0,len(group),chunk):
            t,u=data.tensors(group[j:j+chunk],byte,device)
            with torch.set_grad_enabled(train),torch.autocast(device.type,dtype=torch.bfloat16,enabled=device.type=='cuda'):
                h=model.hidden(t[:,:-1],u[:,:-1])
                y=t[:,1:];real=y==2;ordinary=(y!=0)&~real
                target=y[ordinary]
                scores=model.scores(h[ordinary])
                ce=F.cross_entropy(scores,target,reduction='none')
                loss=ce.sum()
                if not byte:
                    z=model.readout(h[real]);v=u[:,1:][real]
                    ll=numeric_log(model.mode,z,v)
                    if model.mode!='mixture':ll=ll.gather(1,bucket(v)[:,None]).flatten()
                    loss=loss-ll.sum()
                if train:(loss/denom).backward()
                with torch.no_grad():
                    structural=target>=260
                    right=scores.argmax(1)==target
                    sums[:6]+=torch.stack([structural.sum(),ce[structural].sum(),right[structural].sum(),op[target].sum(),right[op[target]].sum(),(y!=0).sum()])
                    if not byte and not train:
                        sums[6]+=real.sum()
                        sums[7]-=numeric_log(model.mode,z).gather(1,bucket(v)[:,None]).sum()
                    sums[8]+=loss.detach()
        if train:
            nn.utils.clip_grad_norm_(model.parameters(),1.,error_if_nonfinite=True)
            opt.step()
            if callback and (batch%250==0 or batch==1):
                callback(batch,dict(sums=sums.tolist(),elapsed=time.monotonic()-start))
    n,nll,acc,ops,ok,tokens,nums,bits,loss=sums.tolist()
    seconds=time.monotonic()-start
    return dict(seconds=seconds,tokens=tokens,graphs_sec=int((data.index[:,0]==split).sum())/seconds,
                structural_nll=nll/n,structural_acc=acc/n,op_acc=ok/ops,numeric_nll=bits/nums if nums else None,loss=loss/tokens)
def train(root,epochs=3):
    data=Data(root)
    steps=len(data.batches(0,0))
    for mode in modes:
        d=root/mode;d.mkdir(exist_ok=True)
        if (d/'test.json').exists():continue
        torch.manual_seed(65031)
        model=Network(mode,**data.config).cuda()
        opt=torch.optim.AdamW(model.parameters(),betas=(.9,.95),weight_decay=.01,fused=True)
        history=[]
        if (d/'latest.pt').exists():
            ck=torch.load(d/'latest.pt',weights_only=True,map_location='cpu')
            model.load_state_dict(ck['model']);opt.load_state_dict(ck['opt']);history=ck['history']
        for e in range(len(history),epochs):
            tr=run(model,data,0,e,opt,e*steps,epochs*steps)
            val=run(model,data,1,0)
            best=not history or val['structural_nll']<min(k['val']['structural_nll'] for k in history)
            history.append(dict(train=tr,val=val))
            for key in (['best','latest'] if best else ['latest']):
                tmp=d/'tmp'
                torch.save(dict(model=model.state_dict(),history=history,opt=opt.state_dict() if key=='latest' else None),tmp)
                tmp.replace(d/(key+'.pt'))
            print(mode,e+1,tr,val,flush=True)
        ck=torch.load(d/'best.pt',weights_only=True,map_location='cpu')
        model.load_state_dict(ck['model'])
        save(d/'test.json',dict(best=len(ck['history']),history=history,test=run(model,data,2,0),parameters=sum(p.numel() for p in model.parameters())))
if __name__=='__main__':train(Path('training/numbers'))
