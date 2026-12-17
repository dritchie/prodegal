"""Diagnostic only. Emit the reachable instructions at the first blocked
end prediction above 90%, for validation with evaluate.mjs control.
"""
import json
import sys
from context_report import load


def slice_root(prefix):
    blocks = []
    for token in prefix[1:]:
        if 32 <= token < 212:
            blocks.append([])
        blocks[-1].append(token)
    keep = {len(blocks)-1}
    for j in reversed(range(len(blocks))):
        if j in keep:
            keep.update(j+1276-t for t in blocks[j] if 1277 <= t < 1789)
    new = {j:i for i,j in enumerate(sorted(keep))}
    seeds = {}
    ids = [1]
    for j in sorted(keep):
        for t in blocks[j]:
            if 1277 <= t < 1789:
                t = 1276+new[j]-new[j+1276-t]
            elif 1789 <= t < 1917:
                t = seeds.setdefault(t,1789+len(seeds))
            ids.append(t)
    return ids+[2]


if __name__ == '__main__':
    _,samples = load(sys.argv[1])
    with open(sys.argv[2]) as f:
        for row in json.load(f):
            event = next((e for e in row['events'] if e['probability']>=.9), None)
            if event:
                temp,index = map(int,row['id'].split('-'))
                ids = slice_root(samples[temp/100,index][:event['position']])
                assert sum(32<=t<212 for t in ids)==event['nodes']-event['unused']
                print(json.dumps(dict(temp=temp/100,index=index,ids=ids)))
