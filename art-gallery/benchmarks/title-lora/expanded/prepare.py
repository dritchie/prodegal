"""Prepare independently authored 18-title pools with rotating 16-title contexts."""
import json,random,hashlib,argparse
from pathlib import Path
from transformers import AutoTokenizer
p=argparse.ArgumentParser();p.add_argument('--root',type=Path,default=Path.home()/'prodegal');a=p.parse_args();root=a.root
out=root/'data/expanded-authored-v1';out.mkdir(exist_ok=True)
split=json.loads((root/'data/split.json').read_text());bank={r['number']:r for r in json.loads((root/'data/titles.json').read_text())['rows']}
add=json.loads((out/'additions.json').read_text()); by={r['number']:r for r in add}
assert len(by)==len(add)==900
assert set(by)==set(split['splits']['train']+split['splits']['validation'])
assert not set(by)&set(split['splits']['test'])
normalize=lambda s:' '.join(s.casefold().split()).strip('.!?"')
seen={normalize(t) for r in bank.values() for t in r['titles']}
for r in add:
 assert r['source']=='assistant-authored' and len(r['titles'])==2
 for t in r['titles']:
  assert normalize(t) not in seen,(r['number'],t)
  seen.add(normalize(t))
tok=AutoTokenizer.from_pretrained(root/'models/Qwen3.5-0.8B',local_files_only=True)
def example(number,target,rng,original_context=False):
 pool=bank[number]['titles']+by[number]['titles']
 available=[i for i in range(18) if i!=target]
 context=list(range(16)) if original_context else rng.sample(available,16)
 rng.shuffle(context)
 assert target not in context and len(set(context))==16
 text=split['prompt']+'\n'.join('- '+pool[i] for i in context)
 prefix=tok.apply_chat_template([{'role':'user','content':text}],tokenize=True,add_generation_prompt=True,enable_thinking=False,return_dict=False)
 answer=tok.encode(pool[target],add_special_tokens=False)+[tok.eos_token_id]
 assert len(prefix+answer)<=512
 return {'artwork':number,'target_index':target,'context_indices':context,'tokens':prefix+answer,'offset':len(prefix),'new_target':target>=16}
manifest={'scheme':'18-title pools; 16 shuffled inputs; separate target; 50% new-target examples; one original-16 context per artwork per epoch','rank':16,'initial_adapter':'full-lora-v2/best','additions_sha256':hashlib.sha256((out/'additions.json').read_bytes()).hexdigest(),'files':{}}
for epoch in range(3):
 rng=random.Random(202612150+epoch);rows=[]
 for n in split['splits']['train']:
  order=list(range(16));random.Random(20261215+n).shuffle(order)
  targets=order[epoch*4:epoch*4+4]+[16,17,16,17]
  for j,t in enumerate(targets):rows.append(example(n,t,rng,original_context=j==4))
 path=out/f'train-epoch-{epoch+1}.json';path.write_text(json.dumps(rows))
 manifest['files'][path.name]={'examples':len(rows),'max_tokens':max(len(r['tokens']) for r in rows),'sha256':hashlib.sha256(path.read_bytes()).hexdigest()}
rng=random.Random(202612159);valid=[]
for n in split['splits']['validation']:
 for j,t in enumerate(rng.sample(range(16),4)+[16,17,16,17]):valid.append(example(n,t,rng,original_context=j==4))
(out/'validation.json').write_text(json.dumps(valid));manifest['validation_examples']=len(valid)
(out/'manifest.json').write_text(json.dumps(manifest,indent=2)+'\n');print(json.dumps(manifest,indent=2))
