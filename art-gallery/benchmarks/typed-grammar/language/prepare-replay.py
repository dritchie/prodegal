import gzip, json, base64
from pathlib import Path
p=Path("cache/pilot")
with open("cache/stage/replay","wb") as stream:
 for size in [900,192]:
    job=json.load(gzip.open(p/f"job-{size}.gz"))
    prior={x['id']:x for x in map(json.loads,(p/f'result-{size}.jsonl').open())}
    cases=[]
    for row in job['rows']:
        i=row['id']
        if i not in prior:continue
        r={'id':i,'g':row['g']}
        if size==900 and 'error' in prior[i]:
            r['ref']=base64.b64encode((p/f'refs/{i}.z').read_bytes()).decode()
        cases.append(r)
    cases.sort(key=lambda x:'ref' not in x)
    assert len(cases)==len(prior)
    data=gzip.compress(json.dumps(cases).encode(),compresslevel=2)
    stream.write(str(len(data)).encode()+b'\n'+data)
