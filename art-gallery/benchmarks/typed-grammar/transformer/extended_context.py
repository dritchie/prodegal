"""Compare a constrained run and a longer replay. Output extended-context.json."""
import json
import sys
from context_report import load, summarize


def pending(ids):
    # Each opcode starts one instruction. Until it finishes, it could still
    # reference outputs up to 512 instructions back. Count only certain misses.
    index = -1
    live = set()
    for token in ids:
        if 32 <= token < 212:
            index += 1
            live.add(index)
        elif 1277 <= token < 1789:
            live.discard(index - (token - 1276))
    return dict(instructions=index+1, unresolved=len(live)-1,
                expired=sum(index-j > 512 for j in live))


def compare(before, after):
    base, old = load(before)
    current, new = load(after)
    limit = base['context']
    assert current['context'] > limit
    assert base == dict(current, context=limit) and old.keys() == new.keys()
    assert len(old) == 1536
    matched = {k for k, ids in old.items() if new[k][:limit] == ids}
    tails = []
    for k, ids in old.items():
        if ids[-1] == 2:
            continue
        longer = new[k]
        tails.append(dict(temp=k[0], index=k[1], matched=k in matched,
                          length=len(longer), finished=longer[-1] == 2,
                          before=pending(ids), after=pending(longer)))
    return dict(config=current, original=limit, matched=len(matched), tails=tails,
                rows=[dict(temp=t, before=summarize(old,t), after=summarize(new,t))
                      for t in (1,.85,None)])


if __name__ == '__main__':
    print(json.dumps(compare(*sys.argv[1:])))
