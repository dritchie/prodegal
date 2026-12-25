"""Reconstruct original reports, independently rerendering potential failures."""
import hashlib,gzip,json,sys,fcntl,time,os
from pathlib import Path
sys.path[:0]=[str(Path(__file__).resolve().parent.parent/x) for x in ('renderer','language')]
from filter192 import Session,save
out=Path('filter192')
metadata=Path('metadata')
def read(p):return json.loads(p.read_bytes())
def sha(x):return hashlib.sha256(x).hexdigest()
def validate():
    a=read(metadata/'endymion-612000.json')
    colors={i:rgb for i,*rgb in a['discarded']}
    assert len(colors)==93146 and min(colors)>=0 and max(colors)<612000
    sample=read(metadata/'validation.json')
    assert len(sample)==len({i for i,x in sample})==2448
    assert {i//1000 for i,x in sample}==set(range(612))
    for i,x in sample:
        assert isinstance(x,list) and bool(x[0])==(i in colors)
        if x[0]:assert x[1:]==colors[i]
    return colors

def prepare():
    colors=validate()
    reports=out/'archive'
    reports.mkdir(exist_ok=True)
    existing=0
    for j in range(612):
        name=f'part-{j:04d}.json'
        rows=[[i,*colors[i]] for i in range(j*1000,j*1000+1000) if i in colors]
        if (out/name).exists():
            assert read(out/name)['discarded']==rows
            existing+=1
        save(reports/name,dict(discarded=rows))
    save(metadata/'resume.json',dict(prefix=612,original=existing,started=time.time()))
    print('Validated sample and',existing,'full shards',flush=True)

def risk(line):
    return any(key in line for key in (b'"form":"growth"',b'"form":"flame"',b'hyperbolic'))

def run():
    lock=(out/'recovery.lock').open('a')
    fcntl.flock(lock,fcntl.LOCK_EX|fcntl.LOCK_NB)
    colors=validate()
    start=read(out/'part-0000.json')['started']
    original=read(Path('graphs/manifest.json'))['shards']
    checked=failures=0
    session=Session()
    try:
        for j in range(612):
            name=f'part-{j:04d}'
            report=out/(name+'.json')
            keep=out/(name+'.jsonl.gz')
            if not report.exists():
                raw=Path('graphs',keep.name).read_bytes()
                assert sha(raw)==original[j]['sha256']
                rows=gzip.decompress(raw).splitlines(keepends=True)
                assert len(rows)==1000
                tests=[json.loads(line) for i,line in enumerate(rows,j*1000) if i not in colors and risk(line)]
                errors={}
                for offset in range(0,len(tests),128):
                    batch=tests[offset:offset+128]
                    results=session.render(batch)
                    for row,x in zip(batch,results,strict=True):
                        if isinstance(x,str):errors[row['id']]=x
                        elif x[0]:raise ValueError(('Unexpected solid',row['id'],x))
                accepted=[line for i,line in enumerate(rows,j*1000) if i not in colors and i not in errors]
                payload=gzip.compress(b''.join(accepted),compresslevel=2,mtime=0)
                save(keep,payload)
                save(report,dict(source=sha(raw),sha256=sha(payload),started=start,
                    kept=len(accepted),errors=list(errors.items()),discarded=read(out/'archive'/report.name)['discarded'],
                    recovered=True,rechecked=len(tests)))
            r=read(report)
            assert r['source']==original[j]['sha256'] and r['sha256']==sha(keep.read_bytes())
            assert r['kept']+len(r['errors'])+len(r['discarded'])==1000
            checked+=r.get('rechecked',1000)
            failures+=len(r['errors'])
            save(metadata/'recovery.json',dict(shards=j+1,checked=checked,failures=failures,updated=time.time()))
            if j%10==0:print(j+1,checked,failures,flush=True)
    finally:session.close()
    if failures!=300:raise RuntimeError(f'Expected 300 failures, got {failures}. Reconciliation required.')
    save(metadata/'verified-prefix.json',dict(checked=checked,failures=failures,shards=612))
if __name__=='__main__':
    if '--prepare' in sys.argv:prepare()
    else:run()
