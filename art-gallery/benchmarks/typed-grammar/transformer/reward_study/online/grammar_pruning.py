"""Candidate edits on typed node lists. The canonical compiler validates the selected edit."""
import math,json

def reachable(nodes):
    live=set()
    todo=[len(nodes)-1]
    while todo:
        i=todo.pop()
        if i in live:continue
        live.add(i)
        todo.extend(int(r.split('.')[0]) for r in nodes[i]['inputs'].values() if not r.startswith('@'))
    ids={i:j for j,i in enumerate(sorted(live))}
    def remap(r):
        if r.startswith('@'):return r
        i,k=r.split('.',1)
        return f'{ids[int(i)]}.{k}'
    return [dict(nodes[i],inputs={k:remap(r) for k,r in nodes[i]['inputs'].items()}) for i in ids]

def proposals(nodes,optional):
    """Form/port identity, bypass label, and unique savings after reachability."""
    seen=set()
    params={id(v['params']):json.dumps(v['params'],sort_keys=True) for v in nodes}
    def add(raw,label):
        a=reachable(raw)
        if len(a)>=len(nodes):return
        key=tuple((v['form'],params[id(v['params'])],tuple(v['inputs'].items())) for v in a)
        if key in seen:return
        seen.add(key)
        yield dict(a=a,label=label,d=len(nodes)-len(a))
    yield from add(nodes,'unreachable')
    for i in reversed(range(len(nodes))):
        node=nodes[i]
        for port,ref in node['inputs'].items():
            label=node['form']+'.'+port
            if port in optional[node['form']]:
                raw=nodes.copy()
                raw[i]=dict(node,inputs={k:r for k,r in node['inputs'].items() if k!=port})
                yield from add(raw,'omit '+label)
            if ref.startswith('@'):continue
            if i==len(nodes)-1:
                if ref.endswith('.art'):
                    yield from add(nodes[:int(ref.split('.')[0])+1],'keep '+label)
                continue
            raw=nodes.copy()
            prefix=f'{i}.'
            for j in range(i+1,len(nodes)):
                v=nodes[j]
                if any(s.startswith(prefix) for s in v['inputs'].values()):
                    raw[j]=dict(v,inputs={k:ref if s.startswith(prefix) else s for k,s in v['inputs'].items()})
            yield from add(raw,'keep '+label)

def select(nodes,optional,rng,prior,compile_one,explore=.15):
    choices=list(proposals(nodes,optional))
    uniform=rng.random()<explore
    def rank(e):
        weight=1 if uniform else prior.get(e['label'],.25)*math.sqrt(e['d'])
        return -math.log(max(1e-30,rng.random()))/weight
    for e in sorted(choices,key=rank):
        g=compile_one(e['a'])
        if g is not None:return dict(e,g=g)
    return None
