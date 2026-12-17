"""Stream and independently audit the remote corpus, including all split assignments."""
import argparse, collections, gzip, hashlib, json, os, pathlib, re, time

os.environ['TOKENIZERS_PARALLELISM']='false'
from tokenizers import Tokenizer

p=argparse.ArgumentParser(description=__doc__)
p.add_argument('output',type=pathlib.Path)
p.add_argument('tokenizer',type=pathlib.Path)
args=p.parse_args()
root=args.output
config=json.loads((root/'config.json').read_text())
tok=Tokenizer.from_file(str(args.tokenizer))
tok.no_truncation()
tok.no_padding()
total=config['parts']*config['size']
seen=bytearray(total)
shapes={}
counts=collections.Counter()
lengths=[]
errors=collections.Counter()
observed=collections.Counter()
start=time.monotonic()
pattern=re.compile(rb'\{"id":(\d+),"seed":(\d+),"structure":"([0-9a-f]{64})","program":(.*)\}\n')
def wait_for(path):
    end=time.monotonic()+900
    while not path.exists():
        if time.monotonic()>end:
            raise TimeoutError(path)
        time.sleep(3)
    return json.loads(path.read_text())
for i in range(config['parts']):
    info=wait_for(root/f'{i:04d}.json')
    hashes=(root/f'{i:04d}.hashes').read_text().splitlines()
    errors.update(info['errors'])
    for f in info['files']:
        split=f['file'].split('/')[0]
        path=root/f['file']
        assert hashlib.sha256(path.read_bytes()).hexdigest()==f['sha256']
        n=0
        with gzip.open(path,'rb') as data:
            for line in data:
                m=pattern.fullmatch(line)
                assert m, path
                id_,seed,shape,raw=m.groups()
                ident=int(id_)
                assert not seen[ident] and ident//config['size']==i
                assert (int(seed)-100000000-ident)%10000000==0
                assert hashlib.sha256(raw).hexdigest()==hashes[ident%config['size']]
                seen[ident]=1
                bucket=int(shape[:8],16)%100
                assert split==('test' if bucket==0 else 'validation' if bucket==1 else 'train')
                assert shapes.setdefault(shape,split)==split
                # Uniformly spaced training samples from every shard, no prompt or EOS.
                if split=='train' and n%200==0:
                    program=json.loads(raw)
                    assert program['version'] in (2,3)
                    lengths.append(len(tok.encode(raw.decode(),add_special_tokens=False).ids))
                n+=1
                counts[split]+=1
        assert n==f['rows']
    if (i+1)%20==0:
        print('Audited',sum(counts.values()),'records',round(time.monotonic()-start,1),flush=True)
assert all(seen)
manifest=wait_for(root/'manifest.json')
assert counts==manifest['counts'] and manifest['unique']==total
lengths.sort()
report={k:v for k,v in manifest.items() if k!='files'}
report.update(structuresBySplit=collections.Counter(shapes.values()),tokenizer=str(args.tokenizer),
              tokenSample=len(lengths),meanTokens=round(sum(lengths)/len(lengths),1),
              tokenPercentiles={str(p):lengths[int((len(lengths)-1)*p/100)] for p in (10,50,90,95,99,100)},
              fits={str(k):sum(n<=k for n in lengths) for k in (2048,4096,8192,16384,32768)})
(root/'audit.json').write_text(json.dumps(report,indent=2))
print(json.dumps(report))
