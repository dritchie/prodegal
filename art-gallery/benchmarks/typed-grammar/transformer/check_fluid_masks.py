"""Run from ~/prodegal with the graph15 vocabulary, profiles and saved samples."""
import json
from pathlib import Path
import constraints as c

v=json.loads(Path('data/tokens-v1/vocab.json').read_text())
c.setup(v)
for op,ports in c.profiles.items():
    for p in ports:
        if {'fluidChannel',c.VELOCITY_CHANNEL}.intersection(p['ref']):
            scalar=(op,p['key'])==('field','field')
            expected='fluidChannel' if scalar else c.VELOCITY_CHANNEL
            assert expected in p['ref'] and p['types'] & (1<<c.ops[expected]), (op,p)
            assert len({'fluidChannel',c.VELOCITY_CHANNEL}.intersection(p['ref']))==1

# Replay all prefixes, including the truncated samples. The old offending
# reference or its consumer opcode must be masked before the graph is complete.
bad=[]
truncated=0
for line in Path('runs/graph15-e10-typed/raw/outputs.jsonl').open():
    row=json.loads(line)
    g=c.grammar(v)
    allowed=next(g)
    for i,t in enumerate(row['ids'][1:],1):
        if not allowed[t]:
            if row['ids'][-1]==2:
                bad.append((row['temp'],row['index'],i,t))
            else:
                truncated+=1
            break
        allowed=g.send(t)
print('Masked incomplete prefixes',truncated)
print('Masked completed draws (temperature, index, position, token)',bad)
assert [r[:2] for r in bad]==[(1,343)]

# Minimal grammar isolates operation availability, mixed-channel references
# and expiration of only one type at the 512-instruction boundary.
from tempfile import TemporaryDirectory
def ref(key,op):
    return dict(key=key,ref={op:1},enum={})
profile=dict(fluid=[],fluidChannel=[dict(key='channel',ref={},enum=dict.fromkeys(
    ['dye','speed','vorticity','velocity'],1)),ref('source','fluid')],
    field=[ref('field','fluidChannel')],advect=[ref('flow','fluidChannel')],
    velocity_transform=[ref('a','fluidChannel')])
toy=dict(ops=[(k,[p['key'] for p in ps]) for k,ps in profile.items()],enums=v['enums'])
with TemporaryDirectory() as tmp:
    path=Path(tmp)/'ports.json'
    path.write_text(json.dumps(dict(profile=profile)))
    c.setup(toy,path)
for structured in (False,True):
    for channel in ('dye','speed','vorticity'):
        for consumer in (34,35,36):
            g=c.grammar(toy,structured)
            allowed=next(g)
            for t in [32,33,c.enums[channel],1277]:
                assert allowed[t]
                allowed=g.send(t)
            assert allowed[34] and not allowed[35] and not allowed[36]
            for t in [33,c.enums['velocity'],1278]:
                assert allowed[t]
                allowed=g.send(t)
            assert allowed[consumer]
            refs=g.send(consumer)
            assert refs[1278] == (consumer==34) and refs[1277] == (consumer!=34)
            g.send(1278 if consumer==34 else 1277)
            for _ in range(510):
                allowed=g.send(32)
            assert not allowed[34] and allowed[35] and allowed[36]
            allowed=g.send(32)
            assert not allowed[35] and not allowed[36]
print('Fluid mask checks passed')
