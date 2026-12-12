"""Constraints for new generator searches. Archived scores and replay stay intact."""
import json
from pathlib import Path

BASELINE = 227
# Historical edit names are checked before sampling, including inherited and
# cached edits. The graph check below also catches newly named constructions.
GHOST_EDITS = frozenset({
    'negative', 'raw', 'unscaled', 'fold', 'interfere', 'braid', 'slip',
    'torn', 'veil', 'frost', 'fault', 'facet', 'bleed', 'break', 'scrape',
})

def check_recipe(config):
    for key, edit in (config.get('tune') or {}).items():
        if key.startswith('jump-') and edit in GHOST_EDITS:
            raise ValueError(f'Excluded warped-copy edit {key}={edit}. Start from iteration {BASELINE}.')

def check_graph(node, path='genome', *, historical_ablation=False):
    if isinstance(node, list):
        for i, child in enumerate(node):
            check_graph(child, f'{path}[{i}]', historical_ablation=historical_ablation)
    if not isinstance(node, dict):
        return
    if not historical_ablation and node.get('op') in ('mix','vectorMix','add','vectorAdd','difference','subtract'):
        def producer(n):
            if isinstance(n,dict) and n.get('op') in ('patternChannel','fluidChannel'):
                return n.get('source')
            return n
        def settings(n):
            return {k:v for k,v in n.items() if k!='artwork' and not (isinstance(v,dict) and 'op' in v)}
        a,b=map(producer,(node.get('a'),node.get('b')))
        if isinstance(a,dict) and isinstance(b,dict) and a.get('op') and a.get('op')==b.get('op') and settings(a)!=settings(b):
            raise ValueError(f"Parallel {a['op']} variants at {path}")
    # A warp may use its own input as a driver. Only a later combination
    # with the original signal creates the forbidden double image.
    if node.get('op') not in ('warp', 'deform', 'advect', 'transform'):
        for left, right in [('a','b'), ('b','a')]:
            original, other = node.get(left), node.get(right)
            if not isinstance(original, dict) or 'op' not in original:
                continue
            while isinstance(other, dict) and other.get('op') in (
                'normalize', 'ridge', 'invert', 'linearRemap', 'terrace', 'threshold'
            ):
                other = other.get('a')
            if (isinstance(other, dict) and other.get('op') in ('warp','deform','advect','transform')
                    and other.get('a') == original):
                raise ValueError(f'Excluded warped-copy blend at {path} ({node.get("op")})')
    for key, child in node.items():
        if key not in ('generationTrace', 'lineage') and isinstance(child, (dict, list)):
            check_graph(child, f'{path}.{key}', historical_ablation=historical_ablation)

def check_manifest(directory):
    directory = Path(directory)
    for row in json.loads((directory/'manifest.json').read_text())['rows']:
        program = json.loads((directory/row['program']).read_text())
        check_graph(program.get('genome', program), row['program'])
