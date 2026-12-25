"""Deterministic dictionary and graph-level splits. Never truncate long programs."""
import argparse,concurrent.futures as cf,hashlib,json,subprocess,sys
from pathlib import Path
from array import array
here=Path(__file__).resolve().parent
def digest(data):return hashlib.sha256(data).hexdigest()
def save(p,data):
    tmp=p.with_suffix(p.suffix+'.tmp')
    tmp.write_bytes(data)
    tmp.replace(p)
    return digest(data)

def build(src,out,workers,verify=False):
    if sys.byteorder!='little':raise RuntimeError('Use little-endian CPU')
    meta=json.loads((src/'manifest.json').read_text())
    out.mkdir(parents=True,exist_ok=True)
    cache=out/'scratch'
    cache.mkdir(exist_ok=True)
    def encode(i):
        stem=f'part-{i:04d}'
        checksum=json.loads((src/(stem+'.json')).read_text())['sha256']
        tmp=cache/(stem+'.local')
        raw=(src/(stem+'.jsonl.gz')).read_bytes()
        assert digest(raw)==checksum
        args=['node',here/'encode.mjs']+(['--verify'] if verify else [])
        body=subprocess.check_output(args,input=raw)
        header,bin=body.split(b'\n',1)
        save(tmp,bin)
        return tmp,json.loads(header),checksum
    with cf.ThreadPoolExecutor(max_workers=workers) as pool:
        parts=list(pool.map(encode,range(meta['shards'])))
    vocab=['pad','bos']+sorted({t for _,head,_ in parts for t in head['vocab']}-{'bos'})
    assert len(vocab)<32768 and len(set(vocab))==len(vocab)
    mapping={t:i for i,t in enumerate(vocab)}
    vh=save(out/'vocab.json',json.dumps(vocab,separators=(',',':')).encode())
    splits={k:dict(rows=0,tokens=0) for k in ('train','validation','test')}
    files=[]
    longest=count=0
    last=-1
    for i,(tmp,head,checksum) in enumerate(parts):
        flat=array('H',tmp.read_bytes())
        lookup=[mapping[t] for t in head['vocab']]
        tokens=array('H',(lookup[j] for j in flat))
        bins={k:bytearray() for k in splits}
        ix={k:[] for k in splits}
        for idx,offset,size in head['rows']:
            assert idx>last and tokens[offset]==mapping['bos'] and tokens[offset+size-1]==mapping['end']
            last=idx
            bucket=int(digest(f'grammar-v2/{idx}'.encode())[:8],16)%100
            split='test' if bucket==0 else 'validation' if bucket==1 else 'train'
            ix[split].append((idx,len(bins[split])//2,size))
            bins[split].extend(tokens[offset:offset+size].tobytes())
            longest=max(longest,size)
            count+=1
        for k,buf in bins.items():
            if not buf:continue
            stem=f'{i:04d}-{k}'
            files.append(dict(split=k,stem=stem,source=checksum,bin=save(out/(stem+'.bin'),buf),
                              idx=save(out/(stem+'.idx'),array('I',(n for row in ix[k] for n in row)).tobytes())))
            splits[k]['rows']+=len(ix[k])
            splits[k]['tokens']+=len(buf)//2
    assert count==meta['kept'] and all(s['rows'] for s in splits.values())
    result=dict(vocabulary=vh,size=len(vocab),splits=splits,files=files,all=dict(max=longest,rows=count))
    save(out/'manifest.json',json.dumps(result,separators=(',',':')).encode())
    print(count,'graphs,',len(vocab),'tokens in vocabulary, longest',longest,splits)

if __name__=='__main__':
    p=argparse.ArgumentParser()
    p.add_argument('--workers',type=int,default=4)
    opts=p.parse_args()
    build(Path('filter192'),Path('tokens'),opts.workers)
