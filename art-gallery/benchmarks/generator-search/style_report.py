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
notes.update({
114:'Fresh independent control. The same generator as 111 with redundant composites removed.',
115:'Iteration 109 development renders with node counts recalculated after composite pruning.',
116:'Distance gradients continue the shapes of sparse marks out into the background.',
117:'Fine noise fills empty areas but produces more interchangeable textures.',
118:'Extra texture gives some clouds depth but does little for the weakest gradients.',
119:'Warping the distance field softens the transition around branches and fracture lines.',
120:'Distortion makes rings less regular. The gain after costs is uncertain.',
121:'Stepped gradients give sparse shapes repeated outlines and reduce graph separation.',
122:'Warping the remaining soft fields failed to cover its cost.',
123:'Replacing the foreground lost much of the line work and failed to cover graph costs.',
124:'Ring offsets gained little after costs. The interval included zero.',
125:'Warped distance gradients add depth around sparse forms. Some dark fields remain nearly blank. Compare with 114 on the same seeds.'})
notes.update({
126:'Broad contour lines separate shapes but sometimes obscure the centers.',
127:'Tighter lines merge into gray patches at preview size.',
128:'More open crosshatching reveals underlying shapes.',
129:'Dense hatching loses line separation and lowers the mean.',
130:'More centers leave a flat reaction sample unresolved.',
131:'Fewer, broader centers recover detail in a previously flat field.',
132:'Side lighting reveals texture but turns too many smooth treatments into relief.',
133:'Higher lighting also fails the rendering style diversity constraint.',
134:'Shallow wave lighting flattens some ridges.',
135:'Steeper wave lighting creates hard highlights without a clear gain.',
136:'Broader reaction centers also improve the second block. Ten graphs were eligible.',
137:'Open hatching preserves the reaction adjustment on development seeds.',
138:'Open hatching and broader reaction centers. Compare with 125 for the combined change and 136 for hatching alone.',
139:'A slower carrier separates Gabor forms at several scales.',
140:'A fast carrier produces densely packed lines and grain.',
145:'Larger shapes give a few designs stronger centers.',
146:'Smaller shapes repeat outlines and lose separation.'})
notes.update({
141:'Fewer vortices simplify some swirls without a reliable gain.',
142:'More vortices change local folds but leave diffuse fields soft.',
143:'Fewer drops sometimes leave large dark areas.',
144:'More drops often create a uniform granular texture.',
147:'Weak modulation leaves broad bands and some flat gradients.',
148:'Stronger modulation interrupts regular bands but the paired interval still includes zero.',
149:'The lower Gabor frequency did not repeat its gain on the second block.',
150:'Larger shapes looked promising, but only five second-block draws changed and the interval includes zero.'})
notes.update({
151:'Fluid displacement breaks up repeated cells, but some soft fields stay blurred.',
152:'Fluid mixed into the field obscures the original forms and costs extra nodes.',
153:'Reusing the field for relief gives contour drawings depth, but reduces operation diversity too much at full rate.',
154:'Translucent contour masks add shading, at a higher node cost.',
155:'Half-rate relief grounds preserve more of the original graphic treatments.',
156:'The reduced rate repeats the improvement on the second block without extra nodes.',
157:'Bright iridescence overwhelms the hatching.',
158:'The displaced ground also washes out fine hatching.',
159:'Advection adds little definition to the softest fields.',
160:'Iridescent luminance adds fine transitions but its gain is uncertain.',
161:'Differences from a self-warped copy give waves and cells depth. Gyroids often become busy.',
162:'The added lattice competes with the original ridges.',
163:'Advection makes some highlights more dramatic but adds too much cost.',
164:'A second luminance path costs more than the score gain.',
165:'Self-warp differences reveal fine multiscale structure, but also produce some dark grain.',
167:'The benefit of treating all three regular families is uncertain on the second block.',
168:'Restrict the difference to waves and cells, leaving gyroid relief alone.',
169:'The same two-family rule improved scores on the second block.',
170:'Omit normalization to save one node on changed graphs with almost identical scores.',
171:'Folding differences into ridges emphasizes highlights on the development block.',
172:'Cell displacement fragments gyroid patterns and adds cost.',
173:'Subtracting a cell-displaced copy also fails to earn its cost.',
174:'Thin outlines are visible on some gradients but often get lost in the surrounding haze.',
175:'Displacement around outlines produces some attractive edges but leaves others diffuse.',
176:'Warped hatching adds detail but sometimes breaks the underlying forms.',
180:'Removing normalization again preserves the mean within 0.001 points while saving a node per changed draw.',
181:'The extra fold did not establish a repeatable gain.'})
notes.update({
166:'A warped gyroid competes with irregular textures and increases graph size.',
177:'Mixing hatching with a displaced copy produces finer interleaved lines.',
178:'Ridge noise interrupts some circular outlines and adds fine facets.',
179:'Subtracting the displaced rings can produce harsh outlines or washed-out fields.',
182:'Strong improvement on irregular textures, but image separation falls below the floor relative to 137.',
183:'Texture differences also score higher on the replication block. Some shadows are too dark.',
184:'A search over 15 source groups retained the difference edit on terrain, ridges, Gabor, fluid, physarum and deposition.',
185:'The selected texture groups repeat the improvement on the second block.',
186:'Braided hatching preserves the original forms while adding depth on the replication block.',
187:'Displaced rings improved the point estimate but the interval crosses zero.',
188:'Combine the contour ground, self-warp differences and braided hatching. Compare with 137.',
189:'Combined recipe on the second 512 seeds. Compare with 138. Some dark and grainy textures remain.'})
notes.update({
190:'Blending differences into soft fields reveals boundaries without obscuring the palette.',
191:'Folding the differences pushes highlights into darker fields. Some haze becomes metallic.',
192:'Inversion washes out texture and sharply lowers the score.',
193:'Restoring original tone softens contrasts and loses much of the detail.',
194:'Short offsets flatten wave relief.',
195:'Long offsets break up highlights on the development block.',
196:'Subtracting relief from rough terrain adds grain to already busy surfaces.',
197:'Partial subtraction still costs more than it earns.',
198:'Blending displaced masks adds a second line weight to the remaining flat contours.',
199:'Contour subtraction creates fine breaks but can obscure forms.',
200:'The soft blend also improves the second block.',
201:'Blended contours repeat the improvement while retaining distinct outlines.',
202:'The long offset does not repeat its development gain reliably.',
203:'The benefit of subtracting contour masks is uncertain on the second block.',
204:'The ridge fold gains more than the soft blend but some of the original softness is lost.',
205:'Combine the ridge fold and contour blend with the earlier structure changes. Compare with 137.',
206:'Combined recipe on the second block. Compare with 138 for the full effect.'})
notes.update({
207:'Displacing rings with ridges fragments edges without a net gain.',
208:'Scraped rings preserve some soft edges but gains are uncertain.',
209:'Fine displacement adds surface grain without a clear improvement.',
210:'Fine noise leaves some reliefs looking like simple concentric circles.',
211:'Self-warp differences improve scores but reduce image separation too far.',
212:'Folded differences give wave textures depth. Check the variety loss in 218.',
213:'Cell differences add structure and dark shadows. Compare with 219.',
214:'Folded cell differences are visually similar but the development gain is uncertain.',
215:'Fluid displacement adds detail to organic relief. Compare with 217.',
216:'Fine noise helps a few highlights without a reliable gain.',
217:'The organic relief improvement did not repeat reliably.',
218:'Mean above 60, with only 92.8% of the image separation of 138.',
219:'Above 60, but darker cell textures leave 94.5% of the image separation of 138.',
220:'Relief-like folds repeat across cell textures. Image separation is below the 95% floor.'})
notes.update({
221:'Adding grain to radial relief has an uncertain benefit on its own.',
222:'Development winner among 243 combinations of the final five rounds.',
223:'Mean above 60, but image separation falls to 91.7% of 138. Keep 206.'})
notes.update({
224:'Run 222 with warped-copy blends removed. Fine noise on radial relief and fluid displacement on organic relief. Compare with 155. The 95% paired interval for net gain is +0.062 to +0.265.',
225:'Run 223 with warped-copy blends removed. Compare with 156. The 95% paired interval for net gain is −0.017 to +0.153. A repeatable improvement remains uncertain.'})
notes.update({
226:'One hatch direction per field. One fracture texture also drops a parallel Warp blend. Compare with 155.',
227:'Single-direction hatching on the second block. Compare with 156, including sample 208.'})
def study(i):
 if i==114:return list(bank(i).values())
 if i==115:
  gd=json.loads((root/'iterations/115/graph-diversity.json').read_text())
  out=[]
  for r,g in zip(study(109),gd,strict=True):
   assert r['id']==g['id']
   out.append(dict(r,g=g['features'],nodes=sum(v for k,v in g['features'].items() if k.startswith('node:'))))
  return out
 if i>115:
  b=study(config(i)['detailBase'])
  if config(i).get('subsets'):
   patch={seed:r for run,fields in config(i)['subsets'] for seed,r in bank(run).items() if not fields or r['choices']['field'] in fields}
  else:patch=bank(i)
  if 'softLight' in config(i).get('tune',{}):
   patch={k:dict(v,style='relief') for k,v in patch.items()}
  return [patch.get(r['seed'],r) for r in b]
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
  a=study(i);base=config(i).get("detailBase",i) if i>=114 else 110 if i in (110,111) else 97 if i>100 else 99 if i>=99 else 93 if i in (93,94,98) else 84;b=study(base)
  m=compare(a,b);m.update(interval=interval(a,b),iteration=i,base=base,note=notes[i],name=config(i)['name'])
  if i>100:
   rules=config(i).get('finish',{})
   additions={v['op'] for rule in rules.values() for v in (rule if isinstance(rule,list) else [dict(op=rule)])}
   m['options']=124+len(additions)
   if i>=114:m['options']+=len(set(config(i).get('detail',{}).values()))
   def jumps(j):
    # Count the final edits. The raw variant omits normalization from the
    # same difference construction, without expanding the active library.
    ops={v for k,v in config(j).get('tune',{}).items() if k.startswith('jump-')}
    if 'unscaled' in ops:ops-= {'unscaled','raw','short','long'}
    return len(ops)
   m['options']+=jumps(i)
   cost=np.log2(m['options']/(129+jumps(base) if i>=126 else 128 if i>=114 else 124))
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
   if f.name=='library-v6.mjs':
    z.writestr(str(f.relative_to(root)),f.read_text().replace('../../guided-generation.js','./engine/guided-generation.js'))
   elif f.is_file():z.write(f,f.relative_to(root))
  z.write(root.parent/'guided-blends.js','guided-blends.js')
  z.writestr('single-pass.mjs',(Path(__file__).parent/'single-pass.mjs').read_text().replace('../../dist/guided-blends.js','./guided-blends.js'))
  for f in ['normalization.json','detail-grid.json','finish-grid.json','style-grid.json','style-selection.json']:z.write(root/f,f)
  for i in ids:z.write(dest/f'{i}.json',f'{i}.json')
  # Candidate ranking changed when redundant composites were removed.
  # Preserve the exact input to the detail stage for historical development seeds.
  inputs={}
  for r in study(115):
   g=json.loads((root/'iterations'/str(r['run'])/r['program']).read_text())['genome']
   g.get('generationTrace',{}).pop('steps',None)
   inputs[r['seed']]=dict(genome=g,choices=r['choices'])
  (dest/'development.json').write_text(json.dumps(inputs,separators=(',',':')))
  z.write(dest/'development.json','development.json')
  for filename in ['jumps.json','routing.json','followup.json','ablation.json']:
   if (dest/filename).exists():z.write(dest/filename,filename)
  z.writestr('package.json','{"type":"module"}')
  z.writestr('sample.mjs',"""import {convertArchivedBlends} from './single-pass.mjs';
import {sampleDetailed} from './source/detail.mjs';
import {sampleFinished} from './source/finish.mjs';
import {sampleStyle} from './source/sampler-v9.mjs';
import {sampleCandidate} from './source/sampler-v8.mjs';
import {readFileSync} from 'node:fs';
const load=f=>JSON.parse(readFileSync(new URL(f+'.json',import.meta.url)));
const c=load(process.argv[2]??'227'),seed=Number(process.argv[3]??c.evaluationStart);
if(c.iteration<226)c.singlePass=false;
const archived=c.detail&&c.evaluationStart===4150001?load('development')[seed]:undefined;
const {genome}=c.detail?sampleDetailed(seed,c,load('normalization'),archived):(c.finish?sampleFinished:c.samplerVersion===9?sampleStyle:sampleCandidate)(seed,c,load('normalization'));
if(c.singlePass)convertArchivedBlends(genome);
console.log(JSON.stringify({format:'prodegal-program',version:2,genome}));
""")
if __name__=='__main__':
 build(list(map(int,sys.argv[1:])) or range(84,228))
 stage(root)
