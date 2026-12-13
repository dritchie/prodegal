"""Advance BASELINE and FIRST together when starting a new search cycle."""
import json
from pathlib import Path

BASELINE = 1049
FIRST = 1059
SELECTED = 1142

def iterations(root: Path):
    # Never publish partial trials or unrelated historic runs.
    current = []
    for folder in (root/'iterations').iterdir():
        if not folder.name.isdigit() or int(folder.name) < FIRST:
            continue
        if not (folder/'config.json').is_file():
            continue
        if (folder/'visual-descriptors.npz').exists() or json.loads((folder/'config.json').read_text()).get('subsets'):
            current.append(int(folder.name))
    return [BASELINE, *sorted(current)]
