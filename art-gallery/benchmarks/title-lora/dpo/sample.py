import json, random, subprocess
from pathlib import Path
import torch
from transformers import AutoTokenizer, Qwen3_5ForCausalLM

root = Path.home() / 'prodegal'
directory = root / 'models/title-qwen0.8b-full-lora-v2-merged'
split = json.loads((root/'data/split.json').read_text())
bank = {r['number']: r['titles'] for r in json.loads((root/'data/titles.json').read_text())['rows']}
ids = sorted(split['splits']['train'])
assert len(ids) == 800
random.Random(827).shuffle(ids)
tok = AutoTokenizer.from_pretrained(directory, local_files_only=True)
model = Qwen3_5ForCausalLM.from_pretrained(directory, dtype=torch.bfloat16,
    attn_implementation='sdpa', local_files_only=True, use_kernels=False).to('cuda').eval()
out = root/'runs/dpo-samples-v1.jsonl'
done = {json.loads(l)['number'] for l in out.read_text().splitlines()} if out.exists() else set()
with out.open('a') as f, torch.inference_mode():
    for i, n in enumerate(ids):
        if n in done:
            continue
        if i % 20 == 0:
            watts, temp = map(float, subprocess.check_output(['nvidia-smi','-i','0',
                '--query-gpu=power.limit,temperature.gpu','--format=csv,noheader,nounits'], text=True).split(','))
            assert watts <= 200 and temp < 82
        prompt = split['prompt'] + '\n'.join('- '+t for t in bank[n])
        prefix = tok.apply_chat_template([dict(role='user', content=prompt)], tokenize=False,
                                         add_generation_prompt=True, enable_thinking=False)
        inputs = tok(prefix, return_tensors='pt', add_special_tokens=False).to('cuda')
        torch.manual_seed(827000+n)
        outputs = model.generate(**inputs, num_return_sequences=8, max_new_tokens=32, do_sample=True,
            temperature=.8, top_p=.9, top_k=0, pad_token_id=tok.eos_token_id, eos_token_id=[248044,tok.eos_token_id])
        titles = tok.batch_decode(outputs[:,inputs.input_ids.shape[1]:], skip_special_tokens=True)
        print(json.dumps(dict(number=n, candidates=[t.strip() for t in titles])), file=f, flush=True)
