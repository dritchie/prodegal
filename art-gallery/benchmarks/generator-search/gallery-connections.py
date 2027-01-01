"""Count reported direct connections, once per graph. Do not rank images."""
from collections import Counter
import json
from pathlib import Path
import sys

root = Path(__file__).resolve().parents[2] / 'dist/atelier/runs'

def keeper_edges(g):
    for node in g:
        for slot, link in node['inputs'].items():
            if link.startswith('@'):
                continue
            yield g[int(link.split('.')[0])]['form'], slot, node['form']

def sample_edges(name):
    for i in range(64):
        g = json.loads((root / name / f'{i:02}.json').read_text())
        yield {tuple(e.split('>')) for e in g['lineage']['edges']}

def motifs(edges):
    # Keep roles distinct. A film over the entire composition has a
    # different effect from modulating one input of a hybrid.
    out = set()
    for source, port, target in edges:
        assert port and source and target
        if port=='flow' and source=='fluid':out.add('Fluid velocity')
        if target=='growth' and port=='initialContours':out.add('Growth from a contour')
        if port=='seedField' and target=='reaction':out.add('Shape seeds a reaction')
        if target=='traceFlow' and port=='field':out.add('Input to a stroke field')
        if port=='driver' and target in ('gabor','physarum','fracture','deposition','branches','tiles','flame'):out.add('Input to a mark generator')
        if port=='mask' and target=='composite':out.add('Masked composite')
        if port=='field' and target in ('applyPalette','glaze','relief','iridescent'):
            out.add('Paint by '+target)
        if source=='art' and target.startswith('post/'):out.add('Whole artwork treatment')
        if source.startswith('post/') and target.startswith('post/'):out.add('Successive whole artwork treatments')
        if target.startswith('hybrid/'):out.add('Hybrid operator')
        if target in ('post/glaze','post/relief','post/iridescent','stage/glaze','stage/relief','stage/iridescent') and port=='field':out.add('Additional surface from a field')
        if target=='linearRemap':out.add('Adjust field range')
        if target=='distanceTransform':out.add('Distance to a contour')
        if target=='multiply':out.add('Multiply two inputs')
        if target.startswith('deform/'):out.add('Deform coordinates')
    return out

def counts(groups):
    rows=[motifs(edges) for edges in groups]
    return {'graphs':len(rows),'counts':dict(Counter(label for row in rows for label in sorted(row)))}

def main(candidate, current, start):
    bank=json.loads((root/'references/forest.json').read_text())
    result={'Keepers':counts([keeper_edges(g) for g in bank])}
    for version, offset in [(current,start),(candidate,0)]:
        series=[f'best-{version}-{j}' for j in range(offset,offset+3)]
        result[str(version)]=counts(graph for name in series for graph in sample_edges(name))
        assert result[str(version)]['graphs']==192
    out=root/f'comparison-{candidate}'/'connections.json'
    out.with_suffix('.tmp').write_text(json.dumps(result))
    out.with_suffix('.tmp').replace(out)
    for label in sorted({k for row in result.values() for k in row['counts']}):
        print(label,*[row['counts'].get(label,0) for row in result.values()])

if __name__=='__main__':main(*map(int,sys.argv[1:]))
