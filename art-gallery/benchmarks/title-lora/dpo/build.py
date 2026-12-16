import json,random,re,itertools,collections
from pathlib import Path
here=Path(__file__).resolve().parent
base=here.parent
ratings={r['number']:r for r in json.loads((here/'ratings.json').read_text())}
samples={r['number']:r['candidates'] for r in map(json.loads,(base/'work/dpo-all.jsonl').read_text().splitlines())}
assert set(samples)==set(json.loads((base/'split.json').read_text())['splits']['train'])
hold=set(random.Random(827).sample(sorted(samples.keys()-ratings.keys()),80))
def norm(t):
    return re.sub(r'\W','',t.lower())
bank={norm(t) for r in json.loads((base.parents[1]/'dist/title-bank/titles.json').read_text())['rows'] for t in r['titles']}
pairs=[]
seen=set()
for file in sorted(here.glob('j?.txt')):
    for line in file.read_text().splitlines():
        if not line.strip():continue
        parts,_,extra=line.partition('|')
        n,g,b=parts.split()
        n=int(n)
        assert n not in seen,n
        seen.add(n)
        titles=samples[n]
        def decode(s):
            return [titles[int(i)-1] for i in s if i!='-']
        good=decode(g)
        bad=decode(b)
        if extra.strip():good.insert(0,extra.strip())
        direct=[]
        if n in ratings:
            r=ratings[n]
            a,c=r['A'],r['B']
            assert a in titles and c in titles
            good=[t for t in good if t not in (a,c)]
            bad=[t for t in bad if t not in (a,c)]
            if r['choice']=='neither':
                bad=[a,c]+bad
            else:
                x,y=(a,c) if r['choice']=='A' else (c,a)
                good.insert(0,x)
                bad.insert(0,y)
                direct=[(x,y)]
        good=list(dict.fromkeys(t for t in good if norm(t) not in bank))
        bad=list(dict.fromkeys(t for t in bad if norm(t) not in {norm(s) for s in good}))
        if not good or not bad:
            print('review',n,good,bad)
            continue
        combos=direct+[(good[i%len(good)],t) for i,t in enumerate(bad)]+list(itertools.product(good,bad))
        for x,y in list(dict.fromkeys(combos))[:3]:
            pairs.append(dict(number=n,chosen=x,rejected=y,holdout=n in hold,
                source='user' if (x,y) in direct else 'user rejection' if n in ratings and y in (ratings[n]['A'],ratings[n]['B']) else 'agent'))
print(len(seen),len(pairs),collections.Counter(p['source'] for p in pairs))
assert len(seen)==800 and len({p['number'] for p in pairs})==800
assert sum(p['source']=='user' for p in pairs)==38
assert all({r['A'],r['B']} <= {p['rejected'] for p in pairs if p['number']==n} for n,r in ratings.items() if r['choice']=='neither')
(here/'preferences.json').write_text(json.dumps(pairs,indent=2)+'\n')
