"""Matched render comparisons within a prior optimization run."""
import json
import subprocess
import tempfile
from pathlib import Path

import numpy as np

from prior_objective import WEIGHTS, utility
from search_policy import check_recipe
from style import evaluate, here, root
from style_metrics import metrics, rows


def render_proposals(config, priors, seeds):
    """Share a scoring pass and temporary directory across proposals."""
    with tempfile.TemporaryDirectory(dir=root/'iterations', prefix='prior-') as tmp:
        path = Path(tmp)
        seed_file = path/'seeds.json'
        seed_file.write_text(json.dumps(seeds))
        manifest = []
        for index, prior in enumerate(priors):
            candidate = dict(config, iteration=index+1, libraryPriors=prior,
                             optimizePriors=True, evaluationSplit='validation')
            check_recipe(candidate)
            config_file = path/'config.json'
            config_file.write_text(json.dumps(candidate))
            workers = [subprocess.Popen(['node', here/'prepare.mjs', config_file, path,
                                         '0', '512', str(j), '4', seed_file]) for j in range(4)]
            statuses = [p.wait() for p in workers]
            if any(statuses):
                raise RuntimeError('Minibatch planning failed')
            batch = []
            for j in range(4):
                batch.extend(json.loads((path/f'manifest-{j}.json').read_text())['rows'])
            if sorted(r['seed'] for r in batch) != sorted(seeds):
                raise ValueError('Mismatched minibatch seeds')
            manifest.extend(sorted(batch, key=lambda r:r['seed']))
        (path/'manifest.json').write_text(json.dumps(dict(size=512, count=len(manifest), rows=manifest)))
        evaluate(path.name, prepared=True)
        graphs = json.loads((path/'graph-diversity.json').read_text())
        draws = rows(path.name)
        with np.load(path/'visual-descriptors.npz') as data:
            for row,graph,e,h,key in zip(draws,graphs,data['emb'],data['colors'],data['ids'],strict=True):
                if row['id'] != graph['id'] or key != row['id']:
                    raise ValueError('Misaligned descriptors')
                c = row['choices']
                row.update(g=graph['features'], e=e, h=h, flow=c.get('marks')=='flow',
                           style=c.get('marks') or c['appearance'])
        return [metrics(draws[j:j+len(seeds)]) for j in range(0,len(draws),len(seeds))]


def feedback(control, candidates):
    """A noisy batch can steer the search but cannot certify the diversity floor."""
    ref = metrics(control)
    records = []
    for m in candidates:
        ratios = {k:float(m[k]/ref[k]) if ref[k]>0 else 1. for k in WEIGHTS}
        value = utility(m['score']-ref['score'], m['nodes']/ref['nodes'], ratios)
        records.append(dict(utility=float(value), score=float(m['score']),
                            nodes=float(m['nodes']), retention=ratios))
    return records
