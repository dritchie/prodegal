"""Stratified agreement check of independently regenerated candidates."""
import sys,json,gzip,random,hashlib
from pathlib import Path
sys.path[:0]=[str(Path(__file__).resolve().parent.parent/x) for x in ('renderer','language')]
from filter192 import Session,save
def main():
    base=Path('metadata')
    archive=json.loads((base/'endymion-612000.json').read_bytes())
    colors={i:rgb for i,*rgb in archive['discarded']}
    assert len(colors)==93146
    manifest=json.loads(Path('graphs/manifest.json').read_bytes())
    rng=random.Random(612000)
    session=Session()
    pending=[]
    def check():
        result=session.render(pending)
        assert len(result)==len(pending)
        records.extend([[r['id'],x] for r,x in zip(pending,result)])
        pending.clear()
        save(base/'validation.json',records)
        print('sample',len(records),flush=True)
    records=[]
    path=base/'validation.json'
    if path.exists():records=json.loads(path.read_bytes())
    try:
        for j in range(612):
            ids=range(j*1000,j*1000+1000)
            sample=rng.sample([i for i in ids if i in colors],2)+rng.sample([i for i in ids if i not in colors],2)
            if j*4<len(records):
                assert [i for i,x in records[4*j:4*j+4]]==sample
                continue
            raw=Path(f'graphs/part-{j:04d}.jsonl.gz').read_bytes()
            assert hashlib.sha256(raw).hexdigest()==manifest['shards'][j]['sha256']
            lines=gzip.decompress(raw).splitlines()
            for i in sample:
                row=json.loads(lines[i%1000])
                assert row['id']==i
                pending.append(row)
            if len(pending)>=128:check()
        if pending:check()
    finally:session.close()
    print('errors',[(i,x[:45]) for i,x in records if isinstance(x,str)])
    print('mismatches',[(i,x,colors.get(i)) for i,x in records if isinstance(x,list) and bool(x[0])!=(i in colors)])
    print('rgb differences',sum(isinstance(x,list) and x[0] and x[1:]!=colors.get(i) for i,x in records))
if __name__=='__main__':main()
