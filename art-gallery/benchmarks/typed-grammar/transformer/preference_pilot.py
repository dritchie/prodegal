"""Build the fixed pilot once from the RLOO review gallery. Keep scores out of the UI."""
import hashlib
import json
import random
from pathlib import Path

root = Path(__file__).resolve().parents[3] / 'dist/graph-training/rloo'
rng = random.Random(901)
galleries = json.loads((root/'follow.json').read_text())['galleries']
held = set(rng.sample(range(24), 7))
groups = {'train': [], 'test': []}
seen = set()
for gallery in galleries:
    step = gallery['step']
    if step > 2900:
        continue
    for i, row in enumerate(gallery['rows']):
        if row['stage'] != 'rendered':
            continue
        key = f'{step}-{i}'
        digest = hashlib.sha256((root/f'{key}.webp').read_bytes()).digest()
        if digest in seen:
            continue
        seen.add(digest)
        # Keep the same evaluation seed in one split across all policies.
        groups['test' if i in held else 'train'].append((key, i, row['artclip']))

pairs = []
for split, pool in groups.items():
    rng.shuffle(pool)
    for j in range(65 if split == 'train' else 25):
        a = pool.pop()
        candidates = [b for b in pool if b[1] != a[1]]
        # Mix broad comparisons with ones where ArtiCLIP has little preference.
        matched = j % 2 == 1
        b = min(candidates, key=lambda b: abs(a[2]-b[2])) if matched else rng.choice(candidates)
        pool.remove(b)
        left, right = rng.sample([a[0], b[0]], 2)
        pairs.append(dict(left=left, right=right, split=split, matched=matched))
rng.shuffle(pairs)
repeats = rng.sample([p for p in pairs[:45] if p['split']=='train'], 10)
for p in repeats:
    pairs.insert(rng.randint(70, len(pairs)), dict(p, left=p['right'], right=p['left'], split='repeat'))
(root/'pilot-v1.json').write_text(json.dumps(pairs, indent=2)+'\n')
