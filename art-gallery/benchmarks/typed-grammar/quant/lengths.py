from tokenizers import Tokenizer
import gzip,json,time,os
from pathlib import Path
os.environ['TOKENIZERS_PARALLELISM']='false'
tok=Tokenizer.from_file('models/Qwen3.5-0.8B/tokenizer.json')
tok.no_padding();tok.no_truncation()
def count(text):return len(tok.encode(text,add_special_tokens=False).ids)
root=Path('runs/quant-v1')
lengths=[[] for _ in range(5)]
start=time.monotonic()
for i in range(500):
    f=root/'lengths'/f'{i}.gz'
    while not f.exists():
        assert time.monotonic()-start<1800
        time.sleep(2)
    for sample in json.loads(gzip.decompress(f.read_bytes())):
        for bucket,text in zip(lengths,sample,strict=True):
            bucket.append(count(text))
    if i%50==0:print(i)
stats=[]
for series in lengths:
    assert len(series)==5000
    series.sort()
    stats.append(dict(mean=round(sum(series)/len(series),1),p50=series[2499],p95=series[4749],p99=series[4949],
                      max=series[-1],fits=[sum(n<=k for n in series) for k in (1024,2048,4096,8192)]))
assert stats[0]['mean']==json.loads(Path('data/compact-v2/audit.json').read_text())['meanTokens']
print(stats)
(root/'review'/'tokens.json').write_text(json.dumps(stats))
