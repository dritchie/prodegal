"""Short on-policy round. Run from ~/prodegal with frozen RLOO modules on PYTHONPATH."""
import copy,json,time,subprocess,sys
from pathlib import Path
import numpy as np,torch
from PIL import Image
from torch.nn import functional as F
from transformers import SiglipVisionModel
import rl_rewards as rr
from rl_policy import load,sample,BATCH
from rloo import update,LR
from probe_extract import net
out=Path(__file__).resolve().parent
limit=25
class Online(rr.Scorer):
    def __init__(self):
        self.tips,size=net('TIPS')
        assert size==448
        self.tips.eval().cuda()
        self.w=torch.tensor(np.load(out/'head.npz')['weight'],dtype=torch.float32,device='cuda')
        self.siglip=SiglipVisionModel.from_pretrained(rr.SIGLIP,local_files_only=True).eval().cuda()
        self.renderer=rr.Worker()
        self.decoder=subprocess.Popen(['node',rr.HERE/'evaluate.mjs','rollout'],stdin=subprocess.PIPE,stdout=subprocess.PIPE,text=True)
    @torch.inference_mode()
    def score(self,ids,start):
        print(json.dumps([dict(temp=1,index=start+i,ids=t) for i,t in enumerate(ids)]),file=self.decoder.stdin,flush=True)
        rows=json.loads(self.decoder.stdout.readline())
        assert len(rows)==len(ids)
        pix=self.renderer.render([(i,r.pop('graph')) for i,r in enumerate(rows) if r['stage']=='ready'],rows)
        valid=sorted(pix)
        assert len(valid)>=.90*len(ids)
        tips=[];sig=[]
        for j in range(0,len(valid),12):
            batch=valid[j:j+12]
            imgs=[Image.fromarray(pix[i]) for i in batch]
            def resize(n):
                x=np.stack([np.asarray(im.resize((n,n),Image.Resampling.BILINEAR)) for im in imgs])
                return torch.from_numpy(x).cuda().float()/255.
            t=F.normalize(self.tips(resize(448).permute(0,3,1,2))[2].mean(1),dim=1)
            v=F.normalize(self.siglip(pixel_values=(resize(224)*2-1).permute(0,3,1,2)).pooler_output.float(),dim=1)
            tips.append(t.cpu());sig.append(v.cpu())
            for i,a in zip(batch,(t@self.w).tolist()):rows[i].update(stage='rendered',tips=a)
        return rows,valid,torch.cat(sig),torch.cat(tips),pix
def run():
    model,cfg,vocab=load()
    ref=copy.deepcopy(model).requires_grad_(False)
    opt=torch.optim.AdamW(model.parameters(),lr=LR,weight_decay=0.,fused=True)
    base=torch.load('runs/rloo.rWm79o/reference.pt',map_location='cpu',weights_only=True)
    archive=base['archive'].cpu()
    stats=base['stats']
    sc=Online()
    try:
        cal=np.load(out/'cal.npy')
        assert cal.std()>0
        torch.manual_seed(612701)
        start=0
        if (out/'restart.pt').exists():
            state=torch.load(out/'restart.pt',map_location='cpu',weights_only=True)
            model.load_state_dict(state['model'])
            opt.load_state_dict(state['optimizer'])
            archive=state['archive']
            start=state['step']
            torch.cuda.set_rng_state(state['rng'])
            assert len((out/'metrics.jsonl').read_text().splitlines())==start
            print('Restored',start,flush=True)
        for step in range(start,limit+3):
            if (out/'STOP').exists():break
            tick=time.monotonic()
            ids=sample(model,cfg,vocab,BATCH)
            rows,valid,v,t,pix=sc.score(ids,12000000+step*BATCH)
            distance=rr.distance(v,archive)
            reward=torch.full((len(rows),),-5.)
            for i,dist in zip(valid,distance.tolist()):
                r=rows[i]
                q=float((r['tips']-cal.mean())/cal.std())
                diversity=np.clip((dist-stats['dmean'])/stats['dsd'],-2,1)
                cost=np.log2(r['generatedNodes']/stats['nodes'])
                waste=r['deadNodes']/r['generatedNodes']
                reward[i]=float(np.clip(q,-3,3)+.5*diversity-.1*cost-.1*waste)
                r.update(quality=q,distance=dist,waste=waste,reward=reward[i].item())
            extra={}
            if step<limit:
                extra=update(model,ref,opt,vocab,ids,reward,True)
                archive=torch.cat([archive,v])[-rr.ARCHIVE:].clone()
                if step==0 or (step+1)%5==0:
                    rr.save(dict(model=model.state_dict(),step=step+1,config=dict(model=cfg),optimizer=opt.state_dict(),archive=archive,rng=torch.cuda.get_rng_state()),out/f'policy-{step+1}.pt')
            if step in [0,10,20] or step>=limit:
                n=len(valid) if step>=limit else 12
                for i in valid[:n]:Image.fromarray(pix[i]).save(out/f'{step}-{i}.webp',lossless=True,method=1)
                np.savez(out/f'features-{step}.npz',valid=valid,sig=v.numpy(),tips=t.numpy())
            m=dict(batch=step,policy=min(step,limit),rendered=len(valid),reward=reward.mean().item(),seconds=time.monotonic()-tick,**extra)
            for k in ['quality','distance','nodes','waste']:m[k]=float(np.mean([rows[i][k] for i in valid]))
            (out/f'batch-{step}.json').write_text(json.dumps(dict(rows=rows,ids=ids),allow_nan=False))
            print(json.dumps(m,allow_nan=False),flush=True)
            with (out/'metrics.jsonl').open('a') as f:print(json.dumps(m),file=f)
            if extra.get('kl',0)>.02:raise RuntimeError('Drift guard')
    finally:sc.close()
if __name__=='__main__':run()
