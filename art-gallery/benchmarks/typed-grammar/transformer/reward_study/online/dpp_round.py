"""Short on-policy round. Run from ~/prodegal with frozen RLOO modules on PYTHONPATH."""
import copy,json,time,subprocess,sys
from pathlib import Path
import numpy as np,torch
from PIL import Image
from torch.nn import functional as F
from transformers import SiglipVisionModel
import rl_rewards as rr
from rl_policy import load,sample,BATCH
from rloo import LR
from probe_extract import net
out=Path(__file__).resolve().parent
from dpp_reward import credit
from dpp_update import update as apply_advantages
start,limit=1000,1250
class Online(rr.Scorer):
    def __init__(self):
        self.tips,size=net('TIPS')
        assert size==448
        self.tips.eval().cuda()
        head=np.load(out/'head.npz')
        self.bias=float(head['bias'])
        self.w=torch.tensor(head['weight'],dtype=torch.float32,device='cuda')
        self.siglip=SiglipVisionModel.from_pretrained(rr.SIGLIP,local_files_only=True).eval().cuda()
        self.dino,size=net('DINOv2')
        assert size==224
        self.dino.eval().cuda()
        self.renderer=rr.Worker(384) if start>=750 else rr.Worker()
        self.decoder=subprocess.Popen(['node',(out.parent.parent/'src/rloo.rWm79o' if start>=750 else rr.HERE)/'evaluate.mjs','rollout'],stdin=subprocess.PIPE,stdout=subprocess.PIPE,text=True)
    @torch.inference_mode()
    def score(self,ids,start):
        print(json.dumps([dict(temp=1,index=start+i,ids=t) for i,t in enumerate(ids)]),file=self.decoder.stdin,flush=True)
        rows=json.loads(self.decoder.stdout.readline())
        assert len(rows)==len(ids)
        pix=self.renderer.render([(i,r.pop('graph')) for i,r in enumerate(rows) if r['stage']=='ready'],rows)
        valid=sorted(pix)
        assert len(valid)>=.90*len(ids)
        tips=[];sig=[];dino=[]
        for j in range(0,len(valid),12):
            batch=valid[j:j+12]
            imgs=[Image.fromarray(pix[i]) for i in batch]
            def resize(n):
                x=np.stack([np.asarray(im.resize((n,n),Image.Resampling.BILINEAR)) for im in imgs])
                return torch.from_numpy(x).cuda().float()/255.
            a=torch.from_numpy(np.stack([np.asarray(im.resize((224,224),Image.Resampling.BICUBIC)) for im in imgs])).cuda().float()/255.
            a=(a-a.new_tensor([.485,.456,.406]))/a.new_tensor([.229,.224,.225])
            dino.append(self.dino(a.permute(0,3,1,2)).last_hidden_state[:,1:].mean(1).cpu())
            t=F.normalize(self.tips(resize(448).permute(0,3,1,2))[2].mean(1),dim=1)
            enc=self.siglip(pixel_values=(resize(224)*2-1).permute(0,3,1,2))
            v=F.normalize(enc.pooler_output.float(),dim=1)
            mean=F.normalize(enc.last_hidden_state.float().mean(1),dim=1)
            t=torch.cat([t,mean],dim=1)/(2**.5)
            assert t.shape[1]==self.w.numel()==1536
            tips.append(t.cpu());sig.append(v.cpu())
            for i,a in zip(batch,(t@self.w+self.bias).sigmoid().tolist()):rows[i].update(stage='rendered',tips=a)
        self.dino_features=torch.cat(dino).numpy()
        return rows,valid,torch.cat(sig),torch.cat(tips),pix
def run():
    model,cfg,vocab=load()
    ref=copy.deepcopy(model).requires_grad_(False)
    opt=torch.optim.AdamW(model.parameters(),lr=LR,weight_decay=0.,fused=True)
    assert not (out/'metrics.jsonl').exists()
    params=json.loads((out/'scale.json').read_text())
    print('DPP',params)
    center=np.load(out/'center.npy') if 'floor' in params else None
    state=torch.load(out.parent/'keeper-e10.v3-1000/policy-1000.pt',map_location='cpu',weights_only=True)
    assert state['step']==start and state['optimizer']['state']
    model.load_state_dict(state['model'])
    opt.load_state_dict(state['optimizer'])
    print('Restored',start,len(opt.state))
    del state
    sc=Online()
    try:
        torch.manual_seed(951250+start)
        for step in range(start,limit+3):
            if (out/'STOP').exists():break
            tick=time.monotonic()
            ids=sample(model,cfg,vocab,BATCH)
            rows,valid,v,t,pix=sc.score(ids,91000000+(step+3*(start//250))*BATCH)
            q=np.array([rows[i]['tips'] for i in valid])
            nodes=[rows[i]['generatedNodes'] for i in valid]
            rewards,advantages,gains,costs,utility=credit(q,sc.dino_features,nodes,center=center,**params)
            sim=v@v.T
            sim.fill_diagonal_(-1)
            distances=1-sim.topk(5).values.mean(1)
            for j,i in enumerate(valid):
                r=rows[i]
                r.update(quality=r['tips'],distance=float(distances[j]),gain=float(gains[j]),penalty=float(costs[j]),
                         reward=float(rewards[j]),waste=r['deadNodes']/r['generatedNodes'])
            reward=torch.tensor(rewards,dtype=torch.float32)
            advantage=torch.tensor(advantages,dtype=torch.float32)
            assert torch.isfinite(advantage).all() and advantage.std()>0
            extra={}
            if step<limit:
                extra=apply_advantages(model,ref,opt,vocab,[ids[i] for i in valid],advantage,True)
                if step==0:assert abs(extra['kl'])<1e-5
                if step==start or (step+1)%5==0:
                    rr.save(dict(model=model.state_dict(),step=step+1,config=dict(model=cfg),
                                 optimizer=opt.state_dict(),dpp=params,rng=torch.cuda.get_rng_state()),out/(f'policy-{step+1}.pt' if step+1==limit else 'rolling.pt'))
            if step%50==0 or step>=limit:
                n=len(valid) if step>=limit else 12
                for i in valid[:n]:Image.fromarray(pix[i]).save(out/f'{step}-{i}.webp',lossless=True,method=1)
            np.savez(out/f'features-{step}.npz',valid=valid,dino=sc.dino_features,sig=v.numpy(),tips=t.numpy())
            m=dict(utility=utility,batch=step,policy=min(step,limit),rendered=len(valid),reward=reward.mean().item(),
                   seconds=time.monotonic()-tick,**extra)
            for k in ['quality','nodes','generatedNodes','waste','gain','distance','penalty']:m[k]=float(np.mean([rows[i][k] for i in valid]))
            m['counts']=sorted(nodes)
            (out/f'batch-{step}.json').write_text(json.dumps(dict(rows=rows,ids=ids),allow_nan=False))
            print(json.dumps(m,allow_nan=False),flush=True)
            with (out/'metrics.jsonl').open('a') as f:print(json.dumps(m),file=f)
    finally:sc.close()
if __name__=='__main__':run()
