"""Evaluate base, converted MLX pilot, and full CUDA adapter on the same GPU."""
import argparse
import gc
import json
import random
import statistics
import time
from pathlib import Path

import torch
from peft import LoraConfig, PeftModel, get_peft_model
from safetensors.torch import load_file
from transformers import AutoTokenizer
from train_cuda import load_model, validate


def load_pilot(base, path):
    names = [n for n, m in base.named_modules() if n.startswith('model.layers.') and isinstance(m, torch.nn.Linear)]
    model = get_peft_model(base, LoraConfig(r=16, lora_alpha=32, lora_dropout=0.05,
                                           target_modules=names, bias='none', task_type='CAUSAL_LM'))
    converted = {}
    for name, value in load_file(path).items():
        name = name.replace('language_model.model.', 'base_model.model.model.', 1)
        name = name.replace('.lora_a', '.lora_A.default.weight').replace('.lora_b', '.lora_B.default.weight')
        converted[name] = value.T.contiguous()
    expected = {n for n, _ in model.named_parameters() if '.lora_' in n}
    assert set(converted) == expected
    status = model.load_state_dict(converted, strict=False)
    assert not status.unexpected_keys
    return model


def main():
    p = argparse.ArgumentParser()
    p.add_argument('--root', type=Path, default=Path.home() / 'prodegal')
    p.add_argument('--run', default='full-lora-v1')
    p.add_argument('--images', type=int, default=24)
    a = p.parse_args()
    root = a.root
    out = root / 'runs' / a.run
    assert (out / 'complete.json').exists()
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
    for variant in ('base', 'pilot', 'full'):
        model = load_model(root / 'models/Qwen3.5-0.8B')
        if variant == 'pilot':
            model = load_pilot(model, root / 'models/pilot-mlx/best.safetensors')
            validation = json.loads((root / 'data/validation.json').read_text())
            pilot_nll = validate(model, validation, 8)
            # Cross-runtime tolerance allows BF16/kernel differences, but catches conversion mistakes.
            expected = 2.7806315422058105
            assert abs(pilot_nll - expected) < 0.08, (pilot_nll, expected)
            print('Pilot conversion validation', pilot_nll, flush=True)
        elif variant == 'full':
            model = PeftModel.from_pretrained(model, out / 'best')
        model.eval()
        merge_check = None
        if variant != 'base':
            validation = json.loads((root / 'data/validation.json').read_text())
            before = validate(model, validation, 8)
            model = model.merge_and_unload(safe_merge=True)
            after = validate(model, validation, 8)
            assert abs(before - after) < 0.03, (variant, before, after)
            merge_check = {'unmerged_validation_nll': before, 'merged_validation_nll': after}
            print(variant, 'merge check', json.dumps(merge_check), flush=True)
            if variant == 'full':
                merged_dir = root / 'models' / ('title-qwen0.8b-' + a.run + '-merged')
                model.save_pretrained(merged_dir)
                tokenizer.save_pretrained(merged_dir)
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
        results['models'][variant] = {'test_nll': test_nll, 'merge_check': merge_check, 'generations': records,
            'summary': {'median_seconds': statistics.median(r['seconds'] for r in records),
                        'exact_bank_copies': sum(r['exact_bank_copy'] for r in records),
                        'length_capped': sum(r['finish_reason'] == 'length' for r in records)}}
        (out / 'evaluation.json').write_text(json.dumps(results, indent=2) + '\n')
        del model
        gc.collect()
        torch.cuda.empty_cache()
    print('EVALUATION COMPLETE', flush=True)


if __name__ == '__main__':
    main()
