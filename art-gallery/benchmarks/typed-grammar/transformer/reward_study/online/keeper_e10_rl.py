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
if out.name.startswith('keeper-e10.v3-'):
    limit=int(out.name.split('-')[-1])
    assert limit>=1000 and limit%250==0
    start=limit-250
else:
    start,limit={'keeper-e10.v2':(0,250),'keeper-e10.v2-500':(250,500),
             'keeper-e10.v2-1000':(500,1000)}[out.name]
resume=start>0
class Online(rr.Scorer):
    def __init__(self):
        self.tips,size=net('TIPS')
        assert size==448
        self.tips.eval().cuda()
        head=np.load(out/'head.npz')
        self.bias=float(head['bias'])
        self.w=torch.tensor(head['weight'],dtype=torch.float32,device='cuda')
        self.siglip=SiglipVisionModel.from_pretrained(rr.SIGLIP,local_files_only=True).eval().cuda()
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
        tips=[];sig=[]
        for j in range(0,len(valid),12):
            batch=valid[j:j+12]
            imgs=[Image.fromarray(pix[i]) for i in batch]
            def resize(n):
                x=np.stack([np.asarray(im.resize((n,n),Image.Resampling.BILINEAR)) for im in imgs])
                return torch.from_numpy(x).cuda().float()/255.
            t=F.normalize(self.tips(resize(448).permute(0,3,1,2))[2].mean(1),dim=1)
            enc=self.siglip(pixel_values=(resize(224)*2-1).permute(0,3,1,2))
            v=F.normalize(enc.pooler_output.float(),dim=1)
            mean=F.normalize(enc.last_hidden_state.float().mean(1),dim=1)
            t=torch.cat([t,mean],dim=1)/(2**.5)
            assert t.shape[1]==self.w.numel()==1536
            tips.append(t.cpu());sig.append(v.cpu())
            for i,a in zip(batch,(t@self.w+self.bias).sigmoid().tolist()):rows[i].update(stage='rendered',tips=a)
        return rows,valid,torch.cat(sig),torch.cat(tips),pix
def run():
    model,cfg,vocab=load()
    ref=copy.deepcopy(model).requires_grad_(False)
    opt=torch.optim.AdamW(model.parameters(),lr=LR,weight_decay=0.,fused=True)
    assert not (out/'metrics.jsonl').exists()
    reference=torch.load(out/'reference.pt' if start>=750 else 'runs/rloo.rWm79o/reference.pt',map_location='cpu',weights_only=True)
    archive=reference['archive']
    stats=reference['stats']
    cal=np.load(out/'cal.npy')
    assert len(cal)==383 and cal.std()>0 and stats['dsd']>0 and len(archive)==rr.ARCHIVE
    keeper_mean,keeper_sd=cal.mean(),cal.std()
    print('Keeper and distance calibration',cal.mean(),cal.std(),stats['dmean'],stats['dsd'],flush=True)
    if resume:
        previous='keeper-e10.v2' if start==250 else f'keeper-e10.v2-{start}'
        if start==750:previous="keeper-e10.v2-1000"
        if start>=1000:previous=f"keeper-e10.v3-{start}"
        state=torch.load(out.parent/previous/f'policy-{start}.pt',map_location='cpu',weights_only=True)
        assert state['step']==start and state['optimizer']['state']
        model.load_state_dict(state['model'])
        opt.load_state_dict(state['optimizer'])
        if start!=750:archive=state['archive']
        assert len(archive)==rr.ARCHIVE
        print('Restored',start,len(opt.state),archive.shape,flush=True)
        del state
    sc=Online()
    try:
        torch.manual_seed(951250+start)
        for step in range(start,limit+3):
            if (out/'STOP').exists() or (out.parent/'keeper-continuous'/'STOP').exists():break
            tick=time.monotonic()
            ids=sample(model,cfg,vocab,BATCH)
            rows,valid,v,t,pix=sc.score(ids,91000000+(step+3*(start//250))*BATCH)
            distances=rr.distance(v,archive)
            for i,dist in zip(valid,distances.tolist(),strict=True):
                r=rows[i]
                q=float((r['tips']-keeper_mean)/keeper_sd)
                bonus=.5*float(np.clip((dist-stats['dmean'])/stats['dsd'],-2,1))
                penalty=.1*max(0.,float(np.log2(r['generatedNodes']/32)))
                r.update(quality=r['tips'],aesthetic=q,distance=dist,diversity=bonus,penalty=penalty,
                         reward=q+bonus-penalty,waste=r['deadNodes']/r['generatedNodes'])
            reward=torch.tensor([rows[i]['reward'] for i in valid])
            assert torch.isfinite(reward).all() and reward.std()>0
            extra={}
            if step<limit:
                extra=update(model,ref,opt,vocab,[ids[i] for i in valid],reward,True)
                if step==0:assert abs(extra['kl'])<1e-5
                archive=torch.cat([archive,v])[-rr.ARCHIVE:].clone()
                if step==start or (step+1)%5==0:
                    rr.save(dict(model=model.state_dict(),step=step+1,config=dict(model=cfg),
                                 optimizer=opt.state_dict(),archive=archive,rng=torch.cuda.get_rng_state()),out/(f'policy-{step+1}.pt' if step+1==limit or limit<=1250 else 'rolling.pt'))
            if step%50==0 or step>=limit:
                n=len(valid) if step>=limit else 12
                for i in valid[:n]:Image.fromarray(pix[i]).save(out/f'{step}-{i}.webp',lossless=True,method=1)
            np.savez(out/f'features-{step}.npz',valid=valid,sig=v.numpy(),tips=t.numpy())
            m=dict(batch=step,policy=min(step,limit),rendered=len(valid),reward=reward.mean().item(),
                   seconds=time.monotonic()-tick,**extra)
            for k in ['quality','nodes','generatedNodes','waste','aesthetic','diversity','distance','penalty']:m[k]=float(np.mean([rows[i][k] for i in valid]))
            (out/f'batch-{step}.json').write_text(json.dumps(dict(rows=rows,ids=ids),allow_nan=False))
            print(json.dumps(m,allow_nan=False),flush=True)
            with (out/'metrics.jsonl').open('a') as f:print(json.dumps(m),file=f)
    finally:sc.close()
if __name__=='__main__':run()
