"""Reuse the pilot split; augment only after splitting, once per training epoch."""
import argparse
import hashlib
import json
import random
from pathlib import Path
from transformers import AutoTokenizer


def main():
    p = argparse.ArgumentParser()
    p.add_argument('--root', type=Path, default=Path.home() / 'prodegal')
    p.add_argument('--epochs', type=int, default=3)
    a = p.parse_args()
    bank_path = a.root / 'data/titles.json'
    manifest = json.loads((a.root / 'data/split.json').read_text())
    assert hashlib.sha256(bank_path.read_bytes()).hexdigest() == manifest['bank_sha256']
    rows = {r['number']: r for r in json.loads(bank_path.read_text())['rows']}
    splits = manifest['splits']
    flat = [i for ids in splits.values() for i in ids]
    assert len(flat) == len(set(flat)) == 1000
    tokenizer = AutoTokenizer.from_pretrained(a.root / 'models/Qwen3.5-0.8B', local_files_only=True)
    output = a.root / 'data/tokenized'
    output.mkdir(exist_ok=True)
    stats = {}
    for epoch in range(a.epochs):
        rng = random.Random(20261214 + epoch)
        examples = []
        for number in splits['train']:
            titles = rows[number]['titles']
            assert len(titles) == len(set(titles)) == 16
            for target in range(16):
                candidates = [j for j in range(16) if j != target]
                rng.shuffle(candidates)
                context = candidates[:rng.randint(8, 15)]
                text = manifest['prompt'] + '\n'.join('- ' + titles[j] for j in context)
                prefix = tokenizer.apply_chat_template(
                    [{'role': 'user', 'content': text}], tokenize=True,
                    add_generation_prompt=True, enable_thinking=False, return_dict=False)
                answer = tokenizer.encode(titles[target], add_special_tokens=False) + [tokenizer.eos_token_id]
                examples.append({'artwork': number, 'target_index': target,
                                 'context_indices': context, 'offset': len(prefix), 'tokens': prefix + answer})
        assert len(examples) == 12800
        path = output / f'train-epoch-{epoch + 1}.json'
        path.write_text(json.dumps(examples))
        stats[path.name] = {'examples': len(examples), 'max_tokens': max(len(r['tokens']) for r in examples),
                            'sha256': hashlib.sha256(path.read_bytes()).hexdigest()}
    # Validation/test examples are byte-identical to the local pilot's held-out data.
    for name in ('validation', 'test'):
        path = a.root / 'data' / f'{name}.json'
        examples = json.loads(path.read_text())
        assert len(examples) == 1600
        for r in examples:
            assert r['artwork'] in splits[name]
            assert r['target_index'] not in r['context_indices']
            assert r['tokens'][-1] == tokenizer.eos_token_id
        stats[name] = {'examples': len(examples), 'sha256': hashlib.sha256(path.read_bytes()).hexdigest()}
    (output / 'manifest.json').write_text(json.dumps(stats, indent=2) + '\n')
    print(json.dumps(stats, indent=2))


if __name__ == '__main__':
    main()
