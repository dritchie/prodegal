"""Replay the pre-fix samples and test chain boundaries in both samplers."""
import json
from pathlib import Path
import sys
import constraints as c

vocab=json.loads(Path('data/tokens-v1/vocab.json').read_text())
c.setup(vocab)
blocked=[]
for line in (Path(sys.argv[1])/'raw/outputs.jsonl').open():
    row=json.loads(line)
    g=c.grammar(vocab)
    allowed=next(g)
    for token in row['ids'][1:]:
        if not allowed[token]:
            blocked.append((row['temp'],row['index']))
            break
        allowed=g.send(token)
print('Previously accepted draws with invalid chains:',blocked)
assert blocked==[(1,333)]

# Simulate a pipeline with no terminal map, then with a valid endpoint.
# Use real schema names so that the fixed _compose flags drive the test.
chain,other,end,op='deform4','transform2','deform3','cross_shade'
refs=[chain,other,end]
c.profiles={k:[] for k in refs}
c.profiles[op]=[dict(key='pipeline',ref=dict.fromkeys(refs),sizes=[0,1,2,3])]
c.requirements=[() for _ in vocab['ops']]
c.available.cache_clear()
for structured in (False,True):
    g=c.grammar(vocab,structured)
    next(g)
    def emit(name):
        return g.send(32+c.ops[name])
    emit(chain)
    assert emit(op).nonzero()[0].tolist()==[16]
    g.send(16)
    emit(other)
    emit(op)
    assert g.send(18).nonzero()[0].tolist()==[1277]
    g.send(1277)
    g.send(1277)
    emit(end)
    emit(op)
    assert g.send(19)[1281]
    assert g.send(1281).nonzero()[0].tolist()==[1277,1281]
    assert g.send(1281).nonzero()[0].tolist()==[1277]
    assert g.send(1277)[32]
print('Pipeline checks passed')
