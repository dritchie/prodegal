"""Usage: python runaway_report.py RUN VOCAB LOGITS > runaway.json"""
import json
import sys
from context_report import load


def inspect(ids, ops, predictions):
    # Track nodes with no consumer. At a root boundary every such node
    # except the root is necessarily outside its dependency closure.
    names, edges, live, events = [], [], set(), []
    boundary = {i: (p,top) for i,p,top in predictions}
    for i,t in enumerate(ids):
        if i in boundary:
            p,top = boundary[i]
            last = len(names)-1
            assert names[last] in ('art','hybrid') and last in live
            if len(live)>1 and top == 2:
                used = {last}
                for j in reversed(range(len(names))):
                    if j in used:
                        used.update(edges[j])
                events.append(dict(position=i, probability=p, root=names[last],
                                   unused=len(names)-len(used), nodes=len(names),
                                   dangling=[names[j] for j in sorted(live-{last})],
                                   following=ops[t-32]))
        if 32 <= t < 212:
            live.add(len(names))
            names.append(ops[t-32])
            edges.append([])
        elif 1277 <= t < 1789:
            ref = len(names)-1-(t-1276)
            assert 0 <= ref < len(names)-1
            edges[-1].append(ref)
            live.discard(ref)
    if ids[-1] == 2:
        assert live == {len(names)-1}
    return events


def main(run, vocab, logits):
    _, samples = load(run)
    ops = [name for name,_ in json.loads(open(vocab).read())['ops']]
    with open(logits) as f:
        predictions = {(t,j):rows for t,j,rows in map(json.loads,f)}
    assert samples.keys() == predictions.keys()
    for (t,j),ids in samples.items():
        events = inspect(ids, ops, predictions[t,j])
        yield dict(id=f'{round(t*100)}-{j:04}', length=len(ids), finished=ids[-1]==2,
                   events=events)


if __name__ == '__main__':
    print(json.dumps(list(main(*sys.argv[1:])), separators=(',',':')))
