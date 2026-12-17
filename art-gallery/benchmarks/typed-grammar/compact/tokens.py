"""Measure the identical Qwen sample used by the JSON audit. Compare record identities."""
import gzip,json,sys,os,time
from pathlib import Path
os.environ['TOKENIZERS_PARALLELISM']='false'
from tokenizers import Tokenizer
src,out=map(Path,sys.argv[1:3])
source=json.loads((src/'audit.json').read_text())
tok=Tokenizer.from_file(source['tokenizer'])
tok.no_truncation()
tok.no_padding()
def wait_for(p):
    deadline=time.monotonic()+600
    while not p.exists():
        if time.monotonic()>deadline:
            raise TimeoutError(p)
        time.sleep(3)
    return json.loads(p.read_text())
def rows(p):
    with gzip.open(p,'rb') as data:
        for row in data:
            yield row
lengths=[]
for idx,f in enumerate(json.loads((src/'manifest.json').read_text())['files']):
    path=f['file']
    wait_for(out/(path+'.verified'))
    if not path.startswith('train/'):
        continue
    for n,(line,raw) in enumerate(zip(rows(out/path),rows(src/path),strict=True)):
        assert line.split(b',"code":',1)[0]==raw.split(b',"program":',1)[0]
        if n%200==0:
            lengths.append(len(tok.encode(json.loads(line)['code'],add_special_tokens=False).ids))
    if len(lengths)%1000==0:
        print(len(lengths),'measured',flush=True)
assert len(lengths)==source['tokenSample']
lengths.sort()
manifest=wait_for(out/'manifest.json')
report={k:v for k,v in manifest.items() if k!='files'}
report.update(tokenizer=source['tokenizer'],tokenSample=len(lengths),meanTokens=round(sum(lengths)/len(lengths),1),
    tokenPercentiles={str(p):lengths[int((len(lengths)-1)*p/100)] for p in (10,50,90,95,99,100)},
    fits={str(k):sum(n<=k for n in lengths) for k in (2048,4096,8192,16384,32768)})
(out/'audit.json').write_text(json.dumps(report,indent=2))
print(report)
