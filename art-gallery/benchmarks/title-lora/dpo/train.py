"""One epoch of sigmoid DPO from the selected step-800 adapter."""
import json, random, sys, time
from pathlib import Path
import torch
import torch.nn.functional as F
from transformers import AutoTokenizer
from peft import PeftModel
src = Path(__file__).resolve().parent
sys.path.insert(0, str(src.parent))
from train_cuda import load_model, collate

root = Path.home()/'prodegal'
out = root/'runs/dpo-v1'
out.mkdir(exist_ok=False)
torch.manual_seed(827)
torch.set_num_threads(4)
base = root/'models/Qwen3.5-0.8B'
tok = AutoTokenizer.from_pretrained(base, local_files_only=True)
model = PeftModel.from_pretrained(load_model(base), root/'runs/full-lora-v2/best', is_trainable=True)
params = [p for p in model.parameters() if p.requires_grad]
assert sum(p.numel() for p in params) == 10822656
for module in model.modules():
    if isinstance(module, torch.nn.Dropout):
        module.p = 0
manifest = json.loads((root/'data/split.json').read_text())
bank = {r['number']:r['titles'] for r in json.loads((root/'data/titles.json').read_text())['rows']}
pairs = json.loads((src/'preferences.json').read_text())
assert {p['number'] for p in pairs} <= set(manifest['splits']['train'])
for p in pairs:
    content = manifest['prompt'] + '\n'.join('- '+t for t in bank[p['number']])
    prefix = tok.apply_chat_template([dict(role='user',content=content)], tokenize=False,
                                     add_generation_prompt=True, enable_thinking=False)
    ids = tok.encode(prefix, add_special_tokens=False)
    p['seq'] = [dict(offset=len(ids), tokens=ids+tok.encode(p[k], add_special_tokens=False)+[tok.eos_token_id],
                     target_index=-1, context_indices=list(range(16))) for k in ('chosen','rejected')]

def margins(batch):
    seq = [s for p in batch for s in p['seq']]
    ids, mask, pos, targets = collate(seq)
    net = model.get_base_model()
    h = net.model(input_ids=ids[:,:-1], attention_mask=mask[:,:-1], use_cache=False).last_hidden_state
    logits = net.lm_head(h[pos[:,0],pos[:,1]])
    scores = -F.cross_entropy(logits.float(),targets,reduction='none')
    sums = scores.new_zeros(len(seq)).index_add(0,pos[:,0],scores)
    return sums[::2]-sums[1::2]

def batches(rows):
    for i in range(0,len(rows),16):
        yield rows[i:i+16]

def delta(batch):
    return .1*(margins(batch)-torch.tensor([p['ref'] for p in batch],device='cuda'))

train = [p for p in pairs if not p['holdout']]
valid = [p for p in pairs if p['holdout']]
assert not {p['number'] for p in valid}.intersection(p['number'] for p in train)
random.Random(827).shuffle(train)
start = time.monotonic()
model.eval()
with torch.no_grad():
    for i,batch in enumerate(batches(train+valid)):
        for p,ref in zip(batch,margins(batch).tolist()):
            p['ref'] = ref
        if i%25==0:
            print('reference',i)
    assert delta(train[:16]).abs().max().item()<.01
model.gradient_checkpointing_enable(gradient_checkpointing_kwargs={'use_reentrant':False})
opt = torch.optim.AdamW(params, lr=5e-6,weight_decay=0)
model.train()
for step,batch in enumerate(batches(train),1):
    opt.zero_grad(set_to_none=True)
    loss = F.softplus(-delta(batch)).mean()
    loss.backward()
    torch.nn.utils.clip_grad_norm_(params,1.,error_if_nonfinite=True)
    opt.step()
    if step%10==0:
        print('update',step,loss.item())
model.eval()
with torch.no_grad():
    d = torch.cat([delta(b) for b in batches(valid)])
    result = dict(steps=step,train=len(train),holdout=len(valid),seconds=time.monotonic()-start,
                  loss=F.softplus(-d).mean().item(),fraction_improved=(d>0).float().mean().item())
    assert torch.isfinite(d).all()
model.save_pretrained(out/'best')
(out/'best.json').write_text(json.dumps(result,indent=2))
print(result)
