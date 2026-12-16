"""Compare selected merged 0.8B adapter with original 2B/4B language components."""
import argparse
import gc
import json
import random
import statistics
import time
from pathlib import Path

import torch
from transformers import AutoTokenizer, Qwen3_5ForCausalLM
from peft import PeftModel
import sys
sys.path.insert(0,str(Path(__file__).resolve().parent.parent))
from train_cuda import load_model, validate


def main():
    p = argparse.ArgumentParser()
    p.add_argument('--root', type=Path, default=Path.home() / 'prodegal')
    p.add_argument('--run', default='expanded-comparison-v1')
    p.add_argument('--images', type=int, default=48)
    a = p.parse_args()
    root = a.root
    out = root / 'runs' / a.run
    out.mkdir(exist_ok=False)
    tokenizer = AutoTokenizer.from_pretrained(root / 'models/Qwen3.5-0.8B', local_files_only=True)
    manifest = json.loads((root / 'data/split.json').read_text())
    bank = json.loads((root / 'data/titles.json').read_text())['rows']
    by_id = {r['number']: r for r in bank}
    ids = sorted(manifest['splits']['test'])
    random.Random(9917).shuffle(ids)
    ids = ids[:a.images]
    test = json.loads((root / 'data/test.json').read_text())
    all_titles = {t.casefold() for r in bank for t in r['titles']}
    results = {'artworks': [{k: by_id[i][k] for k in ('number', 'seed', 'image', 'titles')} for i in ids],
               'models': {}, 'runtime': 'PyTorch CUDA on RTX 3090 at a 200 W cap; BF16 backbone, adapters merged into base weights. Warm generation including prefill, excluding model loading and tokenization.',
               'test_examples': len(test), 'test_artworks': 100,
               'prompt': manifest['prompt'], 'sampling': {'temperature': 0.8, 'top_p': 0.9, 'top_k': 0, 'max_new_tokens': 32}}
    torch.set_num_threads(4)
    for variant in ('full', 'expanded', 'qwen4b'):
        directory = root / 'models' / {'full': 'title-qwen0.8b-full-lora-v2-merged', 'expanded':'Qwen3.5-0.8B', 'qwen4b':'Qwen3.5-4B'}[variant]
        variant_tokenizer = AutoTokenizer.from_pretrained(directory, local_files_only=True)
        assert variant_tokenizer.get_vocab() == tokenizer.get_vocab(), 'Token loss requires identical vocabularies'
        check_messages = [{'role':'user','content':manifest['prompt'] + '\n'.join('- '+t for t in by_id[ids[0]]['titles'])}]
        assert variant_tokenizer.apply_chat_template(check_messages, tokenize=True, add_generation_prompt=True, enable_thinking=False) == tokenizer.apply_chat_template(check_messages, tokenize=True, add_generation_prompt=True, enable_thinking=False), 'Chat templates differ'
        if variant == 'full':
            model = Qwen3_5ForCausalLM.from_pretrained(directory, dtype=torch.bfloat16, attn_implementation='sdpa', local_files_only=True, use_kernels=False).to('cuda')
        elif variant == 'expanded':
            model = PeftModel.from_pretrained(load_model(directory),root/'runs/expanded-authored-v1/best')
            valid=json.loads((root/'data/validation.json').read_text())
            before=validate(model,valid,8)
            model=model.merge_and_unload(safe_merge=True)
            after=validate(model,valid,8)
            assert abs(before-after)<.03,(before,after)
            print('MERGE CHECK',before,after,flush=True)
            model.save_pretrained(root/'models/title-qwen0.8b-expanded-authored-v1-merged')
            tokenizer.save_pretrained(root/'models/title-qwen0.8b-expanded-authored-v1-merged')
        else:
            model = load_model(directory)
        model.eval()
        torch.cuda.reset_peak_memory_stats()
        provenance = json.loads((directory/'provenance.json').read_text()) if (directory/'provenance.json').exists() else {'selected_training_run':'full-lora-v2','step':800,'adapter_sha256':'0bdbb6fc4eb70aa4017e0c27532fa615916bea3502b24e4975446283c9eaad98'}
        if variant=='expanded': provenance={'training_run':'expanded-authored-v1','best':json.loads((root/'runs/expanded-authored-v1/best.json').read_text())}
        test_nll = validate(model, test, 8)
        print(variant, 'test NLL', test_nll, flush=True)
        records = []
        for number in ids:
            content = manifest['prompt'] + '\n'.join('- ' + t for t in by_id[number]['titles'])
            prefix = tokenizer.apply_chat_template([{'role': 'user', 'content': content}],
                tokenize=False, add_generation_prompt=True, enable_thinking=False)
            encoded = tokenizer(prefix, return_tensors='pt', add_special_tokens=False).to('cuda')
            if not records:
                with torch.inference_mode():
                    model.generate(**encoded, max_new_tokens=8, do_sample=False, use_cache=True,
                                   pad_token_id=tokenizer.eos_token_id, eos_token_id=[248044, tokenizer.eos_token_id])
            for sample in range(3):
                torch.manual_seed(10000 + number * 10 + sample)
                torch.cuda.synchronize()
                start = time.perf_counter()
                with torch.inference_mode():
                    generated = model.generate(**encoded, max_new_tokens=32, do_sample=True,
                        temperature=0.8, top_p=0.9, top_k=0, use_cache=True,
                        pad_token_id=tokenizer.eos_token_id, eos_token_id=[248044, tokenizer.eos_token_id])
                torch.cuda.synchronize()
                elapsed = time.perf_counter() - start
                new = generated[0, encoded['input_ids'].shape[1]:].tolist()
                text = tokenizer.decode(new, skip_special_tokens=True).strip()
                norm = text.strip('"').casefold()
                item = {'number': number, 'sample': sample, 'text': text, 'seconds': elapsed,
                        'tokens': len(new), 'finish_reason': 'stop' if new[-1] in [248044, tokenizer.eos_token_id] else 'length',
                        'exact_bank_copy': norm in all_titles,
                        'exact_source_copy': norm in {t.casefold() for t in by_id[number]['titles']}}
                records.append(item)
                print(variant, json.dumps(item), flush=True)
        results['models'][variant] = {'test_nll': test_nll, 'provenance': provenance, 'language_parameters':sum(p.numel() for p in model.parameters()), 'peak_allocated_gpu_gb':torch.cuda.max_memory_allocated()/1e9, 'generations': records,
            'summary': {'median_seconds': statistics.median(r['seconds'] for r in records),
                        'exact_bank_copies': sum(r['exact_bank_copy'] for r in records),
                        'length_capped': sum(r['finish_reason'] == 'length' for r in records), 'median_tokens':statistics.median(r['tokens'] for r in records), 'total_seconds':sum(r['seconds'] for r in records)}}
        (out / 'evaluation.partial.json').write_text(json.dumps(results, indent=2) + '\n')
        (out / 'evaluation.partial.json').replace(out / 'evaluation.json')
        del model
        gc.collect()
        torch.cuda.empty_cache()
    print('EVALUATION COMPLETE', flush=True)


if __name__ == '__main__':
    main()
