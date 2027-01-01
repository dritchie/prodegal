"""Count constructions across saved designs, collections and independent source graphs.
Read a gallery export via favorite-render.mjs first. Never touches the live library.
"""
from pathlib import Path
from collections import Counter,defaultdict
import json,sys

path=Path('favorite-study')/sys.argv[1]
rows=json.loads((path/'index.json').read_text())
root=Path('../../dist/atelier/runs')
def analyze(g):
    traits=set()
    sources={}
    edges=set()
    def base(genome):
        sources[genome['seed']]=genome
        layers=genome.get('layers',genome.get('images',[]))
        if len(layers)>1:traits.add('layered')
        for item in layers:
            mode=item.get('symmetry',{}).get('mode')
            if mode:traits.add('repeat/'+mode)
            field=item.get('field',{})
            if field.get('op')=='shapes':
                traits.add('shape/'+str(field.get('shape')))
            traits.add('material/'+str(item.get('treatment')))
        for item in genome.get('effects',[]):traits.add('effect/'+str(item['op']))
        return 0
    if g['version']==2:
        base(g)
        return traits,sources,edges,0,'direct'
    ns=g['graph']['nodes']
    def visit(k):
        n=ns[k]
        if n['kind']=='source':return base(n['genome'])
        traits.add('any/'+n['method'])
        levels=[]
        for key in 'ab':
            child=ns[n[key]]
            if child['kind']=='hybrid':edges.add(child['method']+' → '+n['method'])
            levels.append(visit(n[key]))
        return 1+max(levels)
    depth=visit(g['graph']['root'])
    traits.add('hybrid')
    if depth>1:traits.add('nested')
    name=ns[g['graph']['root']]['method']
    traits.add('last/'+name)
    return traits,sources,edges,depth,name

traits=defaultdict(list)
groups=defaultdict(list)
seeds=defaultdict(set)
counts=Counter()
for i,row in enumerate(rows):
    tags,sources,edges,depth,name=analyze(row['g'])
    counts[depth]+=1
    for layer in row['g'].get('layers',[]):
        mask=layer.get('mask') or {}
        if mask.get('op')=='patternChannel' and mask.get('channel')=='coverage' and mask['source']['op']=='traceFlow':
            tags.add('direct flow mask')
            if layer['field']==mask['source']['field']:tags.add('direct shared flow input')
            if layer.get('symmetry',{}).get('mode'):tags.add('direct repeated flow mask')
    if {'repeat/rotate','repeat/dihedral'}&tags:tags.add('radial')
    groups[row['collection']].append(i)
    for k in tags|edges:traits[k].append(i)
    for s in sources:seeds[s].add(row['collection'])
def summary(k):
    ix=traits[k]
    return [k,len(ix),len(set(rows[i]['collection'] for i in ix))]
print('Depth',counts,'sources',len(seeds),'multi-collection',sum(len(x)>1 for x in seeds.values()),'max spread',max(map(len,seeds.values())))
order=sorted(traits,key=lambda k:(-summary(k)[2],-len(traits[k]),k))
for prefix in ['last/','any/',' → ','repeat/','material/','effect/','shape/']:
    print(prefix,' '.join('%s %s/%s'%tuple(summary(k)) for k in [k for k in order if prefix in k][:9]))
print([summary(k) for k in ['nested','hybrid','layered','radial']])
for key in ['direct flow mask','direct shared flow input','direct repeated flow mask']:
    print(summary(key),traits[key])
print('collection starts',[(ix[0],name) for name,ix in groups.items()])
def typed(g):
    ops=[n['form'] for n in g]
    return [any(k.startswith('hybrid/') for k in ops),sum(k.startswith('hybrid/') for k in ops)>=2]
def raw(g):
    ns=g.get('graph',{}).get('nodes',{})
    return [bool(ns),sum(k['kind']=='hybrid' for k in ns.values())>=2]
def grid(version,start):
    for j in range(start,start+3):
        for i in range(64):
            yield json.loads((root/f'best-{version}-{j}'/f'{i:02}.json').read_text())
for name,seq,f in [('Keeper bank',json.loads((root/'references/forest.json').read_text()),typed),('Gallery 1454',grid(1454,0),raw)]:
    print(name,[sum(a) for a in zip(*map(f,seq))])
tmp=path/'analysis.tmp'
tmp.write_text(json.dumps(dict(groups=groups,traits=traits,depths=counts),ensure_ascii=False))
tmp.replace(path/'analysis.json')
