"""Local unquantized LoRA pilot. Only omitted-title tokens receive loss."""
from pathlib import Path
import argparse,json,time,random,math
import numpy as np
import mlx.core as mx
import mlx.nn as nn
import mlx.optimizers as optim
from mlx.utils import tree_flatten
from mlx_lm import load
from mlx_lm.tuner.utils import linear_to_lora_layers
from mlx_lm.tuner.trainer import TrainingArgs,train,default_loss,evaluate
from mlx_lm.tuner.callbacks import TrainingCallback
ROOT=Path(__file__).resolve().parent
MODEL='/private/tmp/prodegal-title-lora-model'
# Max target length checked against every dataset before use. Project only target
# hidden positions, avoiding a vocabulary-sized output for every prompt token.
TARGET_WIDTH=16
def title_loss(model,batch,lengths):
    hidden=model.language_model.model(batch[:,:-1])
    pos=lengths[:,0,None]+mx.arange(TARGET_WIDTH)[None,:]
    safe=mx.minimum(pos,batch.shape[1]-1)
    h=hidden[mx.arange(batch.shape[0])[:,None],mx.maximum(safe-1,0)]
    logits=model.language_model.model.embed_tokens.as_linear(h)
    targets=batch[mx.arange(batch.shape[0])[:,None],safe]
    mask=pos<lengths[:,1,None]
    ce=nn.losses.cross_entropy(logits,targets)*mask
    count=mask.sum()
    return ce.astype(mx.float32).sum()/count,count

def dataset(name):
    rows=json.loads((ROOT/'work'/f'{name}.json').read_text())
    assert max(len(r['tokens'])-r['offset'] for r in rows)<=TARGET_WIDTH
    return [(r['tokens'],r['offset']) for r in rows]

def main():
    p=argparse.ArgumentParser();p.add_argument('--steps',type=int,default=800);p.add_argument('--batch',type=int,default=16);p.add_argument('--name',default='pilot');p.add_argument('--smoke',action='store_true');p.add_argument('--targets-per-artwork',type=int,default=16);a=p.parse_args()
    np.random.seed(20261214);mx.random.seed(20261214)
    out=ROOT/'work'/a.name;out.mkdir(parents=True,exist_ok=True)
    model,tok=load(MODEL);model.freeze()
    cfg={'fine_tune_type':'lora','num_layers':24,'lora_parameters':{'rank':16,'scale':2.0,'dropout':0.05}}
    linear_to_lora_layers(model,cfg['num_layers'],cfg['lora_parameters'])
    (out/'adapter_config.json').write_text(json.dumps(cfg,indent=2))
    trainset=dataset('train');valid=dataset('validation')
    if a.targets_per_artwork<16:
        raw=json.loads((ROOT/'work/train.json').read_text());groups={}
        for i,r in enumerate(raw):groups.setdefault(r['artwork'],[]).append(i)
        rng=random.Random(20261215)
        selected=[i for indices in groups.values() for i in rng.sample(indices,a.targets_per_artwork)]
        trainset=[trainset[i] for i in selected]
        (out/'training-selection.json').write_text(json.dumps([{'artwork':raw[i]['artwork'],'target_index':raw[i]['target_index']} for i in selected],indent=2))
    assert max(len(t) for t,_ in trainset)<256
    # Verify the sparse projection against MLX's full masked loss, including EOS.
    model.eval();sample=trainset[0];batch=mx.array([sample[0]]);lengths=mx.array([[sample[1],len(sample[0])]])
    sparse,n=title_loss(model,batch,lengths);dense,m=default_loss(model,batch,lengths);mx.eval(sparse,dense,n,m)
    assert n.item()==m.item() and abs(sparse.item()-dense.item())<0.002,(sparse.item(),dense.item())
    print('Loss equivalence',sparse.item(),dense.item(),'trainable',sum(v.size for _,v in tree_flatten(model.trainable_parameters())),flush=True)
    start=time.perf_counter()
    class Callback(TrainingCallback):
        best=float('inf')
        def record(self,kind,info):
            assert all(math.isfinite(v) for v in info.values() if isinstance(v,float)),info
            record={'kind':kind,'elapsed_seconds':time.perf_counter()-start,**info}
            with (out/'metrics.jsonl').open('a') as f:f.write(json.dumps(record)+'\n')
            print(json.dumps(record),flush=True)
        def on_train_loss_report(self,info):self.record('train',info)
        def on_val_loss_report(self,info):
            self.record('validation',info)
            if info['val_loss']<self.best:
                self.best=info['val_loss'];mx.save_safetensors(str(out/'best.safetensors'),dict(tree_flatten(model.trainable_parameters())))
                (out/'best.json').write_text(json.dumps(info,indent=2))
    args=TrainingArgs(batch_size=a.batch,iters=a.steps,val_batches=2 if a.smoke else -1,steps_per_report=1 if a.smoke else 10,steps_per_eval=25,steps_per_save=25,max_seq_length=256,grad_checkpoint=True,adapter_file=str(out/'adapters.safetensors'))
    schedule=optim.schedulers.join_schedules([optim.schedulers.linear_schedule(1e-6,1e-4,20),optim.schedulers.cosine_decay(1e-4,max(a.steps-20,1),1e-5)],[20])
    (out/'run.json').write_text(json.dumps({'args':vars(a),'training_args':vars(args),'lora':cfg,'device':mx.device_info(),'loss_equivalence_error':abs(sparse.item()-dense.item())},indent=2))
    callback=Callback()
    train(model,optim.AdamW(learning_rate=schedule,weight_decay=0.01),trainset,valid,args=args,loss=title_loss,training_callback=callback)
    final_start=time.perf_counter()
    final_loss=evaluate(model,valid,batch_size=a.batch,num_batches=2 if a.smoke else -1,max_seq_length=256,loss=title_loss)
    callback.on_val_loss_report({'iteration':a.steps,'val_loss':final_loss,'val_time':time.perf_counter()-final_start})
    print('COMPLETE',time.perf_counter()-start,flush=True)
if __name__=='__main__':main()
