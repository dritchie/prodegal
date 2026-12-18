"""Assemble the visually reviewed best–worst study. Run after preference_variants.mjs."""
from pathlib import Path
from collections import Counter
import hashlib
import json
import random

root = Path(__file__).resolve().parents[3] / 'dist/graph-training/rloo'
rng = random.Random(9337)
variants = {
    'gallery': [0,1,2,3,4,7,8,9,11,12,13,14],
    'archive': [0,1,2,4,6,8,9,10,11,12,14],
    'legacy': [1,2,3,4,6,8,10,11,12,13,14,16,17],
    'grammar': [3,7,10,18,23,24,25,26,29],
    'epoch10': [0,1,5,9,13,15,18,20,21],
    'early': [0,1,4,9,10,17,18,23,26,31],
    'middle': [0,3,7,13,15,17,19,22],
    'late': [1,2,4,6,7,9,13,19],
}
# Distinct graphs reviewed as sets of similar visual treatments. No score selection.
peers = [
    '2300-17 2300-14 2900-10 2900-13',
    '2500-4 1100-23 1300-12 1700-2',
    '1500-18 700-18 2900-7 1300-19',
    '50-15 25-13 25-18 200-23',
    '2100-23 2700-0 2300-4 2900-15',
    '100-15 200-0 300-23 900-1',
    '50-1 100-21 200-19 300-20',
    '700-1 25-22 500-17 25-17',
    '1500-21 2100-16 2900-12 1100-21',
    '2100-18 700-6 300-4 200-11',
]
groups = []
used = set()
def add(name, files, split):
    for file in files:
        digest = hashlib.sha256((root/(file+'.webp')).read_bytes()).hexdigest()
        assert digest not in used, file
        used.add(digest)
    rng.shuffle(files)
    groups.append(dict(family=name, images=files, split=split))

# Hold out whole families. Keep evaluation draws with shared seed slots together.
for source, ids in variants.items():
    held = rng.sample(ids, 3) if source not in ('middle','late') else []
    for i in ids:
        name = source+str(i)
        add(name, [f'studies/{name}-{j}' for j in range(4)], 'test' if i in held else 'train')
for i, line in enumerate(peers):
    add(f'peer{i}', line.split(), 'test' if i in (3,6) else 'train')
assert len(groups)==90 and len(used)==360
rng.shuffle(groups)
# Start with a readily visible change before more subtle comparisons.
groups.insert(0, groups.pop(next(i for i,g in enumerate(groups) if g["family"]=="legacy11")))
repeats = rng.sample([g for g in groups[:48] if g['split']=='train'],10)
for g in repeats:
    files=g['images']
    offset=rng.randrange(1,4)
    groups.insert(rng.randint(69,len(groups)),dict(g,images=files[offset:]+files[:offset],split='repeat'))
(root/'study-v1.json').write_text(json.dumps(groups,indent=2)+'\n')
print(Counter(g['split'] for g in groups))
