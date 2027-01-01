"""Shared input readers for keeper studies. Never read holdout votes as examples."""
import gzip,json
from pathlib import Path
import numpy as np
here=Path(__file__).resolve().parent
online=here.parent/'typed-grammar/transformer/reward_study/online'
dist=here.parents[1]/'dist'
atlas=json.loads((dist/'graph-training/rloo/keeper-e10/keeper-atlas/data.json').read_text())
def graphs(folder,j):
 for file in sorted(folder.glob('*.gz')):
  with gzip.open(file) as f:
   if j==0:
    for line in f:yield json.loads(line)
   else:
    for group in json.load(f).values():yield from group
def votes():
 for j,name in enumerate(['grammar_live','grammar_active','grammar_active2','grammar_active3']):
  folder=online/name
  labels=np.load(folder/'labels.npz' if j else online/'grammar_bench/split.npz')
  rows={int(i):(int(y),str(src)) for i,y,src in zip(labels['ids'],labels['y'],labels['source'] if j else labels['fold']) if src!=('test' if j else 0)}
  assert {i for i,(y,s) in rows.items() if y}=={r['id'] for r in atlas if r['study']==j}
  for r in graphs(folder,j):
   if r['id'] not in rows:continue
   keep,source=rows.pop(r['id'])
   yield j,source,keep,r
  assert not rows
