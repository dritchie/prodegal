"""Build the random-only MoE gallery from local training and held-out predictions."""
from pathlib import Path
import gzip, json
import numpy as np

here = Path(__file__).resolve().parent
out = here / '../../../../../dist/graph-training/rloo/keeper-e10/grammar-live'
graphs = out / 'score-graphs'
graphs.mkdir(exist_ok=True)
ids = np.load(here / 'grammar_bench/split.npz')['ids']
scores = np.full(len(ids), np.nan)
for name in ('keeper', 'nonkeeper'):
    data = np.load(here / f'head-bench/{name}-atlas.npz')
    mask = data['index'] < len(ids)
    idx = data['index'][mask]
    np.testing.assert_array_equal(ids[idx], data['ids'][mask])
    scores[idx] = data['base'][mask]
# The benchmark contains held-out rows first, in target order, then policy draws.
target = np.load(here / 'grammar_active3/results.npz')['target']
test = target < len(ids)
np.testing.assert_array_equal(np.sort(target[test]), np.flatnonzero(np.isnan(scores)))
scores[target[test]] = np.load(here / 'head-bench/final-base.npz')['s'][:len(target)][test]
assert np.isfinite(scores).all() and len(set(ids)) == len(ids)
rows = {int(i): float(q) for i,q in zip(ids, 1/(1+np.exp(-scores)))}
book = json.loads((here / 'grammar_live/manifest.json').read_text())
items = {r['id']:r for r in book['items'] if r['id'] in rows}
saved = set()
for part in sorted({r['part'] for r in items.values()}):
    with gzip.open(here / f'grammar_live/part-{part:04d}.jsonl.gz') as shard:
        for line in shard:
            r = json.loads(line)
            i = r['id']
            if i not in rows: continue
            assert items[i]['seed'] == r['seed'] and (out / f'{i}.webp').is_file()
            (graphs / f'{i}.json').write_text(json.dumps(r['g'],separators=(',',':')))
            saved.add(i)
assert saved == rows.keys()
(out / 'scores.tmp').write_text(json.dumps(list(rows.items())))
(out / 'scores.tmp').replace(out / 'scores.json')
print(len(saved), 'random draws')
