"""Compare detail in similarly dark images using the native-scales.py caches.

The lower half is defined per drawing. For a pale ground it includes many
bright patches. Report several brightness cutoffs for the same pairs.
"""
from pathlib import Path
from statistics import median
import json

base = Path('favorite-study/20270101')


def read(name):
    return json.loads((base / (name + '.json')).read_text())


def shared_flow(genome):
    if genome['version'] != 2:
        return False
    for layer in genome.get('layers', genome.get('images', [])):
        mask = layer.get('mask') or {}
        trace = mask.get('source') or {}
        if (mask.get('channel') == 'coverage' and trace.get('op') == 'traceFlow'
                and trace.get('field') == layer.get('field')):
            return True
    return False


def load(*keys):
    fields = [item for k in keys for item in read('scales/' + k)]
    shadows = [item for k in keys for item in read('shadows/' + k)]
    assert len(fields) == len(shadows)
    assert all(a['file'] == b['file'] for a, b in zip(fields, shadows))
    return [dict(a, **b) for a, b in zip(fields, shadows)]


def summary(rows):
    return [round(100 * median(row[k] for row in rows), 2)
            for k in ('brightness', 'contrast', 'spread', 'share')]


saved = load('saved')
private = read('index')
assert len(saved) == len(private) == 132
shared = [i for i, row in enumerate(private) if shared_flow(row['g'])]
assert all(saved[i]['file'] == f'{i:03}' for i in shared)
print('Private shared inputs', shared)
print('Each line gives medians of brightness, contrast, dark patch deviation and share in percent')
for title, rows in [
    ('Saved', saved), ('Shared', [saved[i] for i in shared]),
    ('Others', [row for i, row in enumerate(saved) if i not in shared]),
    ('1640', load(*[f'best-1640-{i}' for i in (12, 13, 14)])),
    ('1670', load('1670')),
]:
    dark = [row for row in rows if row['brightness'] < .35]
    print(title, len(rows), summary(rows), 'darker', len(dark), summary(dark))

old, new = load('casementOld'), load('casementNew')
assert len(old) == len(new) == 64
assert all(a['file'] == b['file'] for a, b in zip(old, new))
for limit in (.25, .30, .35, .40):
    pairs = [(a, b) for a, b in zip(old, new) if max(a['brightness'], b['brightness']) < limit]
    quieter = sum(b['spread'] < a['spread'] for a, b in pairs)
    print('Below', limit, 'both', len(pairs), 'lower', quieter,
          'old', summary([a for a, _ in pairs]), 'new', summary([b for _, b in pairs]))
