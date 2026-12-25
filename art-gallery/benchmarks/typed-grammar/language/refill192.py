"""Derive the FIFO replacement queue deterministically from committed filter reports."""
import fcntl, gzip, hashlib, json, os, subprocess, time
from pathlib import Path

source=Path('graphs')
out=Path('filter192')
queue=Path('refill192')
language=Path(os.environ.get('ART_LANGUAGE','src/benchmarks/typed-grammar/language'))
def read(path):
    return json.loads(path.read_bytes())
def sha(data):
    return hashlib.sha256(data).hexdigest()

def produce():
    queue.mkdir(exist_ok=True)
    lock=(queue/'lock').open('a')
    fcntl.flock(lock,fcntl.LOCK_EX|fcntl.LOCK_NB)
    manifest=read(source/'manifest.json')
    for name,digest in manifest['config']['source'].items():
        assert sha((language/name).read_bytes())==digest
    original=manifest['shards']
    goal=sum(s['size'] for s in original)
    assert goal==1000000
    targets=read(source/'targets.json')
    first=goal
    part=len(original)
    current=0
    wave_end=part
    pending={False:[],True:[]}
    with subprocess.Popen(['node',str(language/'corpus.mjs'),str(queue)],stdin=subprocess.PIPE,
                          stdout=subprocess.PIPE,text=True) as proc:
        try:
            while current<wave_end:
                stem=f'part-{current:04d}'
                report=out/(stem+'.json')
                while not report.exists():
                    time.sleep(2)
                saved=read(report)
                if current<len(original):
                    meta=original[current]
                    offset=meta['first']-(goal-len(targets))
                    labels=targets[offset:offset+meta['size']] if offset>=0 else [None]*meta['size']
                else:
                    meta=read(queue/(stem+'.json'))
                    labels=read(queue/(stem+'.request'))['targets']
                assert meta['sha256']==saved['source'] and len(labels)==meta['size']
                rejected=sorted(r[0] for r in saved['discarded']+saved['errors'])
                assert len(set(rejected))==len(rejected)==meta['size']-saved['kept']
                for i in rejected:
                    assert 0<=i-meta['first']<len(labels)
                    label=labels[i-meta['first']]
                    pending[label is not None].append([i,label])
                current+=1
                for targeted,items in pending.items():
                    while items and (len(items)>=1000 or current==wave_end):
                        batch=items[:1000]
                        del items[:len(batch)]
                        assert first+len(batch)<=10000000
                        request=dict(part=part,first=first,size=len(batch),parents=[x[0] for x in batch],
                                     targets=[x[1] for x in batch])
                        base=queue/f'part-{part:04d}'
                        req=base.with_suffix('.request')
                        if req.exists():
                            assert read(req)==request
                        else:
                            tmp=req.with_suffix('.tmp')
                            tmp.write_text(json.dumps(request))
                            tmp.replace(req)
                        if not base.with_suffix('.json').exists():
                            task=request.copy()
                            if not targeted:del task['targets']
                            proc.stdin.write(json.dumps(task)+'\n')
                            proc.stdin.flush()
                            if not proc.stdout.readline():raise RuntimeError('Generator exited')
                        info=read(base.with_suffix('.json'))
                        assert all(info[k]==request[k] for k in ('part','size','first'))
                        assert info['spec']==manifest['spec']
                        data=base.with_suffix('.jsonl.gz').read_bytes()
                        assert sha(data)==info['sha256']
                        rows=gzip.decompress(data).splitlines()
                        assert len(rows)==len(batch)
                        for j,line in enumerate(rows):
                            row=json.loads(line)
                            assert row['id']==first+j and row['target']==request['targets'][j]
                        first+=len(batch)
                        part+=1
                        tmp=queue/'progress.tmp'
                        tmp.write_text(json.dumps(dict(generated=first-goal,parts=part,updated=time.time())))
                        tmp.replace(queue/'progress.json')
                        print('queued',part-1,first-goal,flush=True)
                if current==wave_end:wave_end=part
        finally:
            proc.stdin.close()
    print('All replacement chains complete',flush=True)
if __name__=='__main__':produce()
