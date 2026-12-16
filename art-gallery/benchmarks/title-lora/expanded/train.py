"""Continue selected rank-16 adapter on authored expanded pools, with fixed validation."""
import json,math,time,random,os,sys,hashlib
from pathlib import Path
import torch
import torch.nn.functional as F
from peft import PeftModel
sys.path.insert(0,str(Path(__file__).resolve().parent.parent))
from train_cuda import load_model,batches
ROOT=Path.home()/'prodegal';DATA=ROOT/'data/expanded-authored-v1';OUT=ROOT/'runs/expanded-authored-v1'
def loss(model,rows):
 length=max(len(r['tokens']) for r in rows);assert length<=512
 ids=torch.zeros((len(rows),length),dtype=torch.long,device='cuda');mask=torch.zeros_like(ids);positions=[];targets=[]
 for i,r in enumerate(rows):
  assert r['target_index'] not in r['context_indices']
  n=len(r['tokens']);ids[i,:n]=torch.tensor(r['tokens'],device='cuda');mask[i,:n]=1
  positions.extend((i,j-1) for j in range(r['offset'],n));targets.extend(r['tokens'][r['offset']:])
 pos=torch.tensor(positions,device='cuda');target=torch.tensor(targets,device='cuda')
 base=model.get_base_model() if hasattr(model,'get_base_model') else model
 hidden=base.model(input_ids=ids[:,:-1],attention_mask=mask[:,:-1],use_cache=False).last_hidden_state
 logits=base.lm_head(hidden[pos[:,0],pos[:,1]])
 return F.cross_entropy(logits.float(),target,reduction='sum'),len(targets)
@torch.no_grad()
def validate(model,rows):
 model.eval();total=0;tokens=0
 for batch in batches(rows,16):
  l,n=loss(model,batch);total+=l.item();tokens+=n
 return total/tokens

def main():
 OUT.mkdir(exist_ok=False);random.seed(20261215);torch.manual_seed(20261215);torch.set_num_threads(4)
 model=PeftModel.from_pretrained(load_model(ROOT/'models/Qwen3.5-0.8B'),ROOT/'runs/full-lora-v2/best',is_trainable=True)
 params=[p for p in model.parameters() if p.requires_grad];assert sum(p.numel() for p in params)==10822656
 model.gradient_checkpointing_enable(gradient_checkpointing_kwargs={'use_reentrant':False})
 validation=json.loads((DATA/'validation.json').read_text());oldvalid=json.loads((ROOT/'data/validation.json').read_text())
 optimizer=torch.optim.AdamW(params,lr=2e-5,weight_decay=.01);best=float('inf');stale=0;step=0;start=time.perf_counter()
 config={'initial_adapter':'full-lora-v2/best','rank':16,'alpha':32,'dropout':.05,'learning_rate':2e-5,'batch':32,'epochs':3,'selection':'expanded validation NLL; original validation reported separately','data':json.loads((DATA/'manifest.json').read_text()),'source_sha256':hashlib.sha256(Path(__file__).read_bytes()).hexdigest()}
 (OUT/'run.json').write_text(json.dumps(config,indent=2))
 def log(kind,**kw):
  record={'kind':kind,'elapsed_seconds':time.perf_counter()-start,**kw}
  with (OUT/'metrics.jsonl').open('a') as f:f.write(json.dumps(record)+'\n');f.flush();os.fsync(f.fileno())
  print(json.dumps(record),flush=True)
 def checkpoint(epoch):
  nonlocal best,stale
  v=validate(model,validation);old=validate(model,oldvalid);assert math.isfinite(v) and math.isfinite(old)
  log('validation',step=step,epoch=epoch,loss=v,original_loss=old)
  folder=OUT/f'checkpoint-{step:06d}';model.save_pretrained(folder)
  torch.save({'optimizer':optimizer.state_dict(),'step':step,'torch_rng':torch.get_rng_state(),'cuda_rng':torch.cuda.get_rng_state_all(),'python_rng':random.getstate()},folder/'resume.pt')
  for f in folder.iterdir():
   if f.is_file():
    with f.open('rb') as h:os.fsync(h.fileno())
  (folder/'complete.json').write_text(json.dumps({'step':step,'epoch':epoch,'validation_loss':v,'original_validation_loss':old}))
  if v<best:
   best=v;stale=0;model.save_pretrained(OUT/'best');(OUT/'best.json').write_text(json.dumps({'step':step,'epoch':epoch,'validation_loss':v,'original_validation_loss':old},indent=2))
  else:stale+=1
  model.train();return stale>=3
 checkpoint(0)
 for epoch in range(3):
  rows=json.loads((DATA/f'train-epoch-{epoch+1}.json').read_text());assert len(rows)==6400
  micro=batches(rows,32,seed=20261215+epoch)
  for cursor,batch in enumerate(micro):
   t=time.perf_counter();lr=2e-5*min(1.,(step+1)/20)
   if step>=20:lr=2e-6+.5*1.8e-5*(1+math.cos(math.pi*(step-20)/580))
   for g in optimizer.param_groups:g['lr']=lr
   optimizer.zero_grad(set_to_none=True);l,n=loss(model,batch);(l/n).backward();norm=torch.nn.utils.clip_grad_norm_(params,1.,error_if_nonfinite=True);optimizer.step();torch.cuda.synchronize();step+=1
   log('train',step=step,epoch=epoch+(cursor+1)/len(micro),loss=l.item()/n,learning_rate=lr,seconds=time.perf_counter()-t,gradient_norm=float(norm),peak_gpu_gb=torch.cuda.max_memory_allocated()/1e9)
   if step%100==0 and checkpoint(epoch+(cursor+1)/len(micro)):break
  if stale>=3:break
 (OUT/'complete.json').write_text(json.dumps({'steps':step,'best_validation_loss':best,'elapsed_seconds':time.perf_counter()-start},indent=2))
 log('complete',steps=step,best_validation_loss=best)
if __name__=='__main__':main()
