"""Build an independent report with compact previews and replayable configs."""
from mix import *
from stage_style import stage
import zipfile,hashlib
dest=root/'style-data'
notes={
84:'Control. Flow dominates the upper tail.',
85:'Substituting hatching and contours halves Flow use, but leaves thin, dark marks.',
86:'Curl adds fine detail to textures. Marbling becomes repetitive when used everywhere.',
87:'Wider, higher-contrast lines recover fine details without adding nodes.',
88:'Replacing all textures with graphic marks creates dark surfaces and loses separation.',
89:'Ridges and terraces add depth. Some reliefs still collapse to flat fields.',
90:'Twisting or displacing textures retains smooth bands, but several still look blurred.',
91:'Bolder marks plus curled texture. More distinct line work, with repeated marbling.',
92:'Highest eligible development utility among 48 mixes. Half of relief draws also test ridges or terraces.',
93:'Independent control. Same generator as 84 on a fresh block of seeds.',
94:'Frozen recipe 92, evaluated on the same fresh seeds as 93.',
95:'Bending and adding contours to relief raised cost more than quality.',
96:'Replacing tonal and atmospheric work removed two styles. Rejected despite the score gain.',
97:'Apply the graphic adjustment to 80% and texture curl to 50%. Development block.',
98:'Same reduced rates on the first audit block. These seeds informed the adjustment.',
99:'Independent control on a third block of 512 seeds.',
100:'Frozen reduced rates. This block was reserved after comparing the first two.'}
notes.update({
101:'Fine lines add detail, but the softest shapes remain diffuse.',
102:'Curl increases detail and score, with repeated smoke-like textures.',
103:'Additional relief reduces the range of operations.',
104:'Lower contrast flattens relief and reduces the score.',
105:'Incised lines add texture but reduce image and operation diversity.',
106:'Self-warp adds irregular edges with a single new node.',
107:'Distortion of existing relief did not justify the extra nodes.',
108:'Stronger shadows reduced color separation without a clear gain.',
109:'Best eligible mixture on development seeds. Compare with 97.',
110:'Reproduction of recipe 100 on independent seeds.',
112:'Bloom added cost without a reliable gain.',
113:'Wider line spacing showed a small uncertain gain.',
111:'Selected mixture on independent seeds. Compare with 110.'})
def study(i):
 if i==110:return list(bank(i).values())
 if i>100:
  b=study(110 if i==111 else 97)
  if i==109:
   from finish_grid import combine
   recipe=config(i)['finish']
   def rules(key):
    return [(next(j for j in range(101,109) if config(j)['finish'].get(key)==v['op']),v['until']) for v in recipe[key]]
   return combine(b,rules('soft'),rules('relief'))
  return [bank(i).get(r['seed'],r) for r in b]
 if i in (91,92):return blend(*config(i)['params'])[0]
 if i in (97,98):
  b=study(84 if i==97 else 93);a=study(92 if i==97 else 94)
  return [v if ((r['seed']*0x9e3779b1)&0xffffffff)/2**32<{'texture':.5,'graphic':.8}.get(r['choices']['appearance'],1) else r for r,v in zip(b,a)]
 if i in (99,100):
  a=bank(99).copy()
  if i==100:a.update(bank(100))
  return list(a.values())
 if i in (93,94):
  a=bank(93).copy()
  if i==94:a.update(bank(94))
  return list(a.values())
 return cohort(i)
def interval(a,b):
 x=np.array([[r['artclip']-s['artclip'],r['nodes'],s['nodes']] for r,s in zip(a,b)])
 rng=np.random.default_rng(8712)
 g,n,k=np.concatenate([x[rng.integers(512,size=(500,512))].mean(axis=1) for _ in range(20)]).T
 return np.quantile(g-2*np.maximum(0,np.log2(n/k)),[.025,.975]).tolist()
def build(ids):
 dest.mkdir(exist_ok=True)
 records=[]
 for i in ids:
  a=study(i);base=110 if i in (110,111) else 97 if i>100 else 99 if i>=99 else 93 if i in (93,94,98) else 84;b=study(base)
  m=compare(a,b);m.update(interval=interval(a,b),iteration=i,base=base,note=notes[i],name=config(i)['name'])
  if i>100:
   rules=config(i).get('finish',{})
   additions={v['op'] for rule in rules.values() for v in (rule if isinstance(rule,list) else [dict(op=rule)])}
   m['options']=124+len(additions)
   cost=np.log2(m['options']/124)
   m['net']-=cost;m['interval']=[v-cost for v in m['interval']]
  changed=[j for j,(x,y) in enumerate(zip(a,b)) if x['sha256']!=y['sha256']]
  m['changed']=len(changed)
  m['rows']=[{k:r[k] for k in ['id','seed','artclip','nodes','style','flow','run']} for r in a]
  records.append(m)
  (dest/f'{i}.json').write_text(json.dumps(config(i),indent=2))
  print(i,m['score'],m['interval'],flush=True)
 (dest/'study.json').write_text(json.dumps(records,separators=(',',':')))
 with zipfile.ZipFile(dest/'replay.zip','w',zipfile.ZIP_DEFLATED) as z:
  for f in (root/'source').rglob('*'):
   if f.is_file():z.write(f,f.relative_to(root))
  for f in ['normalization.json','finish-grid.json','style-grid.json','style-selection.json']:z.write(root/f,f)
  for i in ids:z.write(dest/f'{i}.json',f'{i}.json')
  z.writestr('package.json','{"type":"module"}')
  z.writestr('sample.mjs',"""import {sampleFinished} from './source/finish.mjs';
import {sampleStyle} from './source/sampler-v9.mjs';
import {sampleCandidate} from './source/sampler-v8.mjs';
import {readFileSync} from 'node:fs';
const load=f=>JSON.parse(readFileSync(new URL(f+'.json',import.meta.url)));
const c=load(process.argv[2]??'111'),seed=Number(process.argv[3]??c.evaluationStart);
const {genome}=(c.finish?sampleFinished:c.samplerVersion===9?sampleStyle:sampleCandidate)(seed,c,load('normalization'));
console.log(JSON.stringify({format:'prodegal-program',version:2,genome}));
""")
if __name__=='__main__':
 build(list(map(int,sys.argv[1:])) or range(84,114))
 stage(root)
