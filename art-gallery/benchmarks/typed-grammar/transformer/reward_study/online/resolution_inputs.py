from keeper_e10_train import d,read
import json,gzip
base=d/'eval750'
graphs={r['index']:r['graph'] for file in base.glob('graphs-*.json') for r in read(file)}
rows=[]
for row in read(base/'predictions.json'):
    batch,i=row['name'].rsplit('-',1)
    rows.append(dict(graph=graphs[read(base/(batch+'.json'))['start']+int(i)],id=row['name'],digest=row['digest']))
with gzip.open(d/'resolution/inputs.gz','wt') as f:json.dump(rows,f)
