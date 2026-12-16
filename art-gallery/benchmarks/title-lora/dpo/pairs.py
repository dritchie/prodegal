import itertools, json, random, re
from pathlib import Path
base = Path(__file__).resolve().parents[1]
dist = base.parents[1]/'dist'
bank = json.loads((dist/'title-bank/titles.json').read_text())['rows']
train = set(json.loads((base/'split.json').read_text())['splits']['train'])
def norm(t):
    return re.sub(r'\W','',t.lower())
seen = {norm(t) for r in bank for t in r['titles']}
by_id = {r['number']:r for r in bank}
rng = random.Random(909)
pairs = []
for line in (base/'work/dpo-samples.jsonl').read_text().splitlines():
    row = json.loads(line)
    n = row['number']
    assert n in train and len(row['candidates']) == 8
    options = [t for t in row['candidates'] if norm(t) not in seen and '\n' not in t]
    choices = [(a,b) for a,b in itertools.combinations(options,2) if norm(a)!=norm(b)
               and (abs(len(a.split())-len(b.split()))<=1)==(len(pairs)%2==0)]
    if not choices:
        continue
    a,b = rng.choice(choices)
    if rng.random()<.5:
        a,b = b,a
    seen.update([norm(a),norm(b)])
    r = by_id[n]
    assert len(r['titles'])==16 and (dist/'title-bank'/r['image']).is_file()
    pairs.append(dict(number=n, originals=r['titles'], image=r['image'], A=a, B=b))
    if len(pairs)==48:
        break
assert len({p['number'] for p in pairs})==48
rng.shuffle(pairs)
(dist/'title-dpo/pairs.json').write_text(json.dumps(pairs,indent=2)+'\n')
for p in pairs[:5]:
    print(p['A'], '/', p['B'])
