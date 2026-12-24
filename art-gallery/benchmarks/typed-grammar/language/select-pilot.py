import gzip,json,random,sys,pathlib
p=pathlib.Path('cache/pilot')
def order():
 r=random.Random(10233)
 a,b=list(range(9500)),list(range(9500,10000))
 r.shuffle(a);r.shuffle(b)
 return [b.pop() if i%20==19 else a.pop() for i in range(10000)]
def get(ids):
 wanted=set(ids)
 for shard in range(11):
  with gzip.open(p/f'{shard}.jsonl.gz') as src:
   for line in src:
    x=json.loads(line)
    if x['id'] in wanted:yield x
size=int(sys.argv[1])
ids=order()[:int(sys.argv[2])]
data={x['id']:x for x in get(ids)}
rows=[]
for i in ids:
 row=data[i]
 if size==900:
  path=p/'examples'
  path.mkdir(exist_ok=True)
  (path/f'{i}.json').write_text(json.dumps(row,separators=(',',':')))
  del row['og']
 del row['graph']
 rows.append(row)
with gzip.open(p/f'job-{size}.gz','wt',compresslevel=3) as file:
 json.dump(dict(size=size,rows=rows),file,separators=(',',':'))
