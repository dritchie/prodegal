"""Rebuild the continuous9 training keeper reference from the four local studies."""
import gzip
import hashlib
import json
from pathlib import Path

import numpy as np

from operation_groups import grouped_rates

root = Path(__file__).resolve().parent
out = root.parents[4] / 'dist/graph-training/rloo/keeper-e10/continuous9'


def records(folder, original):
    if original:
        for part in folder.glob('part-*.jsonl.gz'):
            with gzip.open(part) as stream:
                yield from map(json.loads, stream)
    else:
        for part in folder.glob('*.gz'):
            with gzip.open(part) as stream:
                for group in json.load(stream).values():
                    yield from group


def main():
    step = json.loads((out / 'run.json').read_bytes())['ready'][-1]
    config = json.loads((out / str(step) / 'progress.json').read_bytes())['files']['config.json']
    head = hashlib.sha256((root / 'grammar_active3/combo_moe10-0.npz').read_bytes()).hexdigest()
    assert config['head'] == head
    rows = []
    total = 0
    for name in ['bench', 'active', 'active2', 'active3']:
        original = name == 'bench'
        folder = root / ('grammar_' + name)
        labels = np.load(folder / ('split.npz' if original else 'labels.npz'))
        # Match grammar_active3_fit.py, including the random arm in round three.
        train = labels['fold'] != 0 if original else labels['source'] != 'test'
        total += int(train.sum())
        ids = set(labels['ids'][train & (labels['y'] == 1)])
        found = {}
        for record in records(root / 'grammar_live' if original else folder, original):
            key = record['id']
            if key in ids:
                ops = [node['form'] for node in record['graph']]
                assert found.setdefault(key, ops) == ops
        assert found.keys() == ids
        print(name, len(found))
        rows.extend(dict(ops=ops) for ops in found.values())
    assert (total, len(rows)) == (21725, 2513)
    result = dict(head=head, count=len(rows), groups=grouped_rates(rows))
    (out / 'keeper-groups.json').write_text(json.dumps(result, sort_keys=True))


if __name__ == '__main__':
    main()
