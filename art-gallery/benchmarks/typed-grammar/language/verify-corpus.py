"""Read each completed shard once and check it independently of the generator."""
import collections, gzip, hashlib, json, pathlib, sys, time
root=pathlib.Path(sys.argv[1])
def read(name):return json.loads((root/name).read_text())
def sha(path):return hashlib.sha256(path.read_bytes()).hexdigest()
def save(phase):
    status=dict(verified=verified,phase=phase,updated=time.time(),targeted=sum(targets.values()),forms=len(counts),nodes=sum(counts.values()))
    tmp=root/'verification.tmp'
    tmp.write_text(json.dumps(status))
    tmp.replace(root/'verification.json')
config=read('config.json')
spec=read('spec.json')
spec_sha=sha(root/'spec.json')
verified=0
counts=collections.Counter()
targets=collections.Counter()
done=set()
try:
    save('checking')
    while True:
        status=read('status.json')
        if status['phase']=='failed':raise RuntimeError('Generator stopped')
        available=[p for p in sorted(root.glob('part-*.json')) if p.name not in done]
        if not available:
            if status['phase']=='complete':break
            time.sleep(3)
            continue
        for path in available:
            meta=read(path.name)
            assert meta['spec']==spec_sha
            part=meta['part']
            assert path.stem==f'part-{part:04d}' and 0<=part<config['shards']
            assert meta['first']==part*config['size']
            data=path.with_suffix('.jsonl.gz')
            assert sha(data)==meta['sha256']
            freq=collections.Counter()
            n=0
            with gzip.open(data) as stream:
                for line in stream:
                    r=json.loads(line)
                    idx=meta['first']+n
                    assert r['id']==idx and r['g']['version'] in (2,3)
                    # Recover the proposal index to check disjoint seed ranges.
                    proposal=(r['seed']*244002641)&0xffffffff
                    assert (proposal-10000000)//256==idx
                    names=[x['form'] for x in r['graph']]
                    assert 1<=len(names)<=96 and 'art' in spec['forms'][names[-1]]['outputs']
                    if part>=config['ordinary']:
                        assert r['target'] in names
                        targets[r['target']]+=1
                    else:assert r['target'] is None
                    freq.update(names)
                    n+=1
            assert n==meta['size']==config['size'] and freq==meta['counts']
            counts.update(freq)
            done.add(path.name)
            verified+=n
            save('checking')
    manifest=read('manifest.json')
    assert counts==manifest['counts'] and set(counts)==set(spec['forms'])
    assert targets==collections.Counter(read('targets.json'))
    assert verified==config['shards']*config['size']
    assert len(done)==len(manifest['shards'])==config['shards']
    save('verified')
    print('Verified',verified,'records')
except BaseException:
    save('failed')
    raise
