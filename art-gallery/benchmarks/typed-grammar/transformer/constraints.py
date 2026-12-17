"""Streaming token constraints. Port domains come exclusively from training."""
import json, math, struct
from functools import lru_cache
from pathlib import Path
import numpy as np

N=2048
# Internal output type only. The model emits the same fluidChannel opcode
# for both types, followed by a single channel enum token.
VELOCITY_CHANNEL='fluidChannel:velocity'

def mask(ids):
    a=np.zeros(N,dtype=bool)
    a[list(ids)]=True
    assert a.any()
    return a

@lru_cache(None)
def interval(lo,hi):
    return mask(range(lo,hi+1))

def port(p):
    if p['enum']:
        trie={}
        for label in p['enum']:
            seq=[enums[label]] if label in enums else [5,277+len(label),*[277+ord(c) for c in label]]
            node=trie
            for t in seq:node=node.setdefault(t,{})
        p['trie']=trie
    if 'min' in p:
        lo,hi=math.ceil(p['min']),math.floor(p['max'])
        tokens=list(range(277+lo,278+min(999,hi)))
        tokens.extend(range(211+max(1,lo//1000),212+hi//1000))
        if p['key']=='outputMin' and p.get('real'):tokens.extend([10,11])
        if p['key']=='minForkSpacing' and p.get('real'):tokens.extend([12,13,14])
        if p.get('real') and p['key']=='angle':tokens.append(3)
        if p.get('real') and p['key']=='isoLevel':tokens.append(4)
        if p['min']==0:tokens.append(9)
        p['digits']=mask(tokens)
    if 'length' in p:p['sizes']=sorted(map(int,p['length']))
    if p['ref']:p['types']=sum(1<<ops[k] for k in p['ref'])

def setup(vocab,path='runs/graph15-v1/ports.json',schema_path='data/tokens-v1/schema.json'):
    global ops,profiles,enums,requirements,continuations,deformations
    ops={k:i for i,(k,_) in enumerate(vocab['ops'])}
    ops[VELOCITY_CHANNEL]=len(ops)
    enums={s:i+1917 for i,s in enumerate(vocab['enums'])}
    profiles=json.loads(Path(path).read_text())['profile']
    # Several opcodes have the same arguments but different fixed flags.
    # Only a pipeline reference supplies the context for a continuation.
    schema=json.loads(Path(schema_path).read_text()) if any(
        'pipeline' in keys for _,keys in vocab['ops']) else {}
    deformations={k for k,v in schema.items() if v['fixed'].get('op')=='deform'}
    continuations={k for k in deformations if schema[k]['fixed'].get('_compose')}
    requirements=[]
    for k,keys in vocab['ops']:
        ps=profiles[k]
        assert [p['key'] for p in ps]==keys
        for p in ps:
            if 'fluidChannel' in p['ref']:
                if p['key']=='flow' or (k.startswith('velocity_') and p['key'] in ('a','b')):
                    p['ref'][VELOCITY_CHANNEL]=p['ref'].pop('fluidChannel')
            port(p)
        requirements.append(tuple(p['types'] for p in ps if p['ref'] and 0 not in p.get('sizes',())))
    available.cache_clear()

@lru_cache(4096)
def available(seen):
    return mask(i+32 for i,req in enumerate(requirements) if all(seen&t for t in req))

def number(p):
    token=yield p['digits']
    if 212<=token<277:
        base=(token-211)*1000
        yield interval(277+max(0,math.ceil(p['min'])-base),277+min(999,math.floor(p['max'])-base))
    elif token in (3,4):
        # Big endian, nonnegative finite doubles sort in byte order.
        low=struct.pack('>d',p['min'])
        high=struct.pack('>d',min(1.,p['max']))
        lower=upper=True
        for a,b in zip(low,high):
            v=(yield interval(277+(a if lower else 0),277+(b if upper else 255)))-277
            lower &= v==a
            upper &= v==b

def pipeline_options(types,refs):
    # A continuation is possible only if some earlier instruction can end
    # the chain. References can be shared, including across pipeline slots.
    terminal=deformations-continuations
    end=[r for r in refs if types[len(types)+1276-r] in terminal]
    single=[r for r in refs if types[len(types)+1276-r] not in continuations]
    chain=[r for r in refs if types[len(types)+1276-r] in deformations] if end else []
    return single,end,chain


def art_groups(types,pending):
    # The serializer writes layers in order, then the pipeline.
    stack=sorted(pending)
    def suffix(port):
        result=[]
        while stack and types[stack[-1]] in port['ref']:
            result.append(stack.pop())
            # Plain base layers can begin a nested artwork.
            if port is layers and types[result[-1]] in ('layer3','layer4'):break
        return list(reversed(result))
    _,layers,pipeline=profiles['art']
    stages=suffix(pipeline)
    images=suffix(layers)
    if any(len(types)-j>512 for j in stages+images):return {}
    if len(images) in layers['sizes'] and len(stages) in pipeline['sizes']:
        return dict(layers=images,pipeline=stages)
    return {}

def grammar(vocab,structured=False):
    """Yield allowed next-token bitmaps and consume the selected token."""
    seen=0
    types=[]
    pending=set()
    seeds=0
    palettes={}
    while True:
        choices=available(seen)
        # The last artwork defines the result. Unused instructions are
        # eliminated after EOS, before materializing the executable graph.
        if types and types[-1] in ('art','hybrid'):
            choices=choices.copy()
            choices[2]=True
        t=yield choices
        if t==2:
            while True:yield interval(2,2)
        op=vocab['ops'][t-32][0]
        output=op
        index=len(types)
        groups=art_groups(types,pending) if structured and op=='art' else {}
        for p in profiles[op]:
            key=p['key']
            refs=[]
            if p['ref']:
                refs=[1276+index-j for j in range(max(0,index-512),index) if types[j] in p['ref']]
            pipeline=key=='pipeline' and bool(p['ref'])
            if pipeline:
                single,end,chain=pipeline_options(types,refs)
                continuing=False
                if not end:
                    refs=single
                # Structured ordering is optional. Do not force a malformed
                # suffix when reusing the existing art-group heuristic.
                stages=groups.get(key,[])
                if any(types[j] in continuations and
                       (i+1==len(stages) or types[stages[i+1]] not in deformations)
                       for i,j in enumerate(stages)):
                    groups.pop(key)
            count=1
            if 'sizes' in p:
                sizes=p['sizes'] if refs or not p['ref'] else [0]
                if key in groups:sizes=[len(groups[key])]
                count=(yield mask(16+n for n in sizes))-16
            for slot in range(count):
                if p['ref']:
                    legal=refs
                    if pipeline:
                        if continuing:
                            legal=end if slot==count-1 else chain
                        elif slot==count-1:
                            legal=single
                    if key in groups:
                        legal=[1276+index-groups[key][slot]]
                    tok=yield mask(legal)
                    j=index+1276-tok
                    if pipeline:
                        continuing=types[j] in continuations
                    pending.discard(j)
                elif p.get('seed'):
                    tok=yield interval(1789,1789+min(seeds,127))
                    if tok==1789+seeds:seeds+=1
                elif 'trie' in p:
                    trie=p['trie']
                    while trie:
                        tok=yield mask(trie)
                        if op=='fluidChannel' and key=='channel' and tok==enums['velocity']:
                            output=VELOCITY_CHANNEL
                        trie=trie[tok]
                elif structured and op=='applyPalette' and key in ('palette','light'):
                    palettes[key]=yield p['digits']
                elif structured and op=='applyPalette2' and key in palettes:
                    # The background must repeat the contour palette and light.
                    yield interval(palettes[key],palettes[key])
                else:yield from number(p)
        types.append(output)
        pending.add(index)
        seen|=1<<ops[output]
        if len(types)>512 and types[-513] not in types[-512:]:
            seen &= ~(1<<ops[types[-513]])

class Batch:
    def __init__(self,vocab,n,structured=False):
        self.states=[grammar(vocab,structured) for _ in range(n)]
        self.allowed=np.stack([next(g) for g in self.states])
    def step(self,ids):
        for j,(g,t) in enumerate(zip(self.states,ids)):
            self.allowed[j]=g.send(t)
    def prune(self,keep):
        self.states=[self.states[j] for j in keep]
        self.allowed=self.allowed[keep]
