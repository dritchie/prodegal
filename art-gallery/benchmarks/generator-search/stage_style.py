"""Rebuild complete report iterations from sparse substitution banks."""
import report_window
import re
import gzip,json,math,sys,shutil
from pathlib import Path
from collections import Counter
from statistics import median,stdev
from PIL import Image
from concurrent.futures import ThreadPoolExecutor
source=Path('art-gallery/dist/generator-search')
def read(path):return json.loads(path.read_text())
def encode(value):return json.dumps(value,separators=(',',':'),ensure_ascii=False)
def compress(path,data):path.write_bytes(gzip.compress(encode(data).encode(),mtime=0))
def stage(root):
 local=root.resolve()==source.resolve()
 if not local:
  # Never overlay a historical publication: stale downloads would still ship.
  if root.exists() and any(root.iterdir()):
   raise ValueError('Stage into an empty dist/generator-search directory')
  root.mkdir(parents=True,exist_ok=True)
  for name in ['index.html','search.js','search.css','load-report.js']:
   shutil.copyfile(source/name,root/name)
 output=root/'batches'
 output.mkdir(exist_ok=True)
 active=set(report_window.iterations(source))
 report=[m for m in read(source/'style-data/study.json') if m['iteration'] in active]
 if {m['iteration'] for m in report}!=active:raise ValueError('Rebuild the current study before staging')
 norm=read(source/'normalization.json')
 results=[];records={};graphs={};assets={}
 library=read(source/'iterations/84/snapshot.json')
 size=read(source/'iterations/84/results.json')['config']['librarySize']
 for m in report:
  i=m['iteration']
  if i==84:continue
  config=read(source/f'iterations/{i}/config.json')
  config.update(librarySize=dict(size,options=m.get("options",size["options"])),evaluationSplit='validation')
  rows=[];details={};skeletons=set();low=0
  for row in m['rows']:
   k=row['run'];d=source/f'iterations/{k}'
   if k not in records:
    records[k]={r['id']:r for r in read(d/'manifest.json')['rows']}
    graphs[k]={r['id']:r['skeleton'] for r in read(d/'graph-diversity.json')}
   key=row['id'];r=records[k][key]
   assert row['seed']==r['seed']==config['evaluationStart']+len(rows)
   skeletons.add(graphs[k][key])
   low+=sum(v[1] for v in r['choices']['palette']['lch'])/len(r['choices']['palette']['lch'])<.035
   score=row['artclip'];nodes=row['nodes']
   details[key]=dict(choices=r['choices'],edits=r['edits'])
   rows.append(dict(id=key,seed=r['seed'],split='validation',choices=dict(field=r['choices']['field']),image=f'../../batches/{key}.webp',program=f'../{k}/'+r['program'],artclip=score,nodes=nodes,scoreZ=(score-norm['scoreMean'])/norm['scoreSD'],nodeZ=(math.log(nodes)-norm['logNodesMean'])/norm['logNodesSD'],candidates=r['candidates'],exploratory=r['exploratory']))
   if 'membership' in row:
    rows[-1].update({k:row[k] for k in ('membership','dominant','styleZ')})
   assets[key]=(d,r)
  assert len(rows)==len(details)==512
  scores=sorted(r['artclip'] for r in rows)
  summary=dict(count=len(rows),meanScore=m['score'],meanNodes=m['nodes'],scoreSE=stdev(scores)/len(rows)**.5,p10Score=.9*scores[51]+.1*scores[52],medianNodes=median(r['nodes'] for r in rows),fieldCounts=Counter(r['choices']['field'] for r in rows))
  diversity=dict(count=len(rows),color=dict(meanPairwise=m['color']),appearance=dict(medianNearestNeighbor=m['image']),graph=dict(medianNearestNeighbor=m['graph']),uniqueSkeletons=len(skeletons),lowChromaPaletteFraction=low/len(rows))
  rec=dict(config=config,summary=dict(validation=summary),diversity=dict(validation=diversity),rows=rows,completeBatch=True,visualReview=dict(sample='512 paired seeds',observation=m['note'],searchImplication=f"Reference run {m['base']} · {m['changed']} changed renders."))
  if i>100 and i!=110:
   rec['visualReview']['searchImplication']+=f" · Net {m['net']:+.2f} · Retained "+' / '.join(f"{k} {v:.1%}" for k,v in m['retention'].items())
  if i>=297 or config.get('varietyWeights'):
   from prior_objective import WEIGHTS
   weighted=sum(w*(m['retention'][k]-1) for k,w in config.get('varietyWeights',WEIGHTS).items())
   joint=m['net']+weighted
   summary.update(jointGain=joint,varietyContribution=weighted)
   rec['visualReview']['searchImplication']+=f" · Variety contribution {weighted:+.2f} · Raw combined gain {joint:+.2f}"
  if 'aesthetic' in m:
   summary['aesthetic']=m['aesthetic']
   if i!=report_window.BASELINE:
    verdict='passes' if m['aesthetic']['eligible'] else 'fails'
    rec['visualReview']['searchImplication']+=f" · Style-adjusted gain {m['aesthetic']['gain']:+.3f} · {verdict} paired variety floor · Long-term minimum {m['aesthetic']['longFloor']:.1%}"
  results.append(rec)
  compress(output/f'{i}.json.gz',{**rec,'rows':[{**r,**details[r['id']]} for r in rows]})
  (output/f'{i}.json').write_text(encode(config))
 compress(output/'library.json.gz',library)
 from style_encoder import MODEL, PROMPTS, REVISION
 data=dict(classifier=dict(model=MODEL,revision=REVISION,prompts=PROMPTS),normalization=norm,iterations=results,baseline=report_window.BASELINE,selected=report_window.SELECTED)
 (root/'batches.js').write_text('window.GENERATOR_SEARCH='+encode(data).replace('<','\\u003c')+';')
 shutil.copyfile(source/'style-data/replay.zip',output/'replay.zip')
 def publish(item):
  key,(d,r)=item;preview=output/(key+'.webp')
  if not local:
   program=root/'iterations'/d.name/r['program']
   program.parent.mkdir(exist_ok=True,parents=True)
   g=read(d/r['program']);g['genome'].get('generationTrace',{}).pop('steps',None)
   program.write_text(encode(g))
  if preview.exists() and local:return
  image=d/r['image']
  if not image.exists():image=Path('/private/tmp/prodegal-search/raw-images')/d.name/r['image']
  side=288 if local else 256
  with Image.open(image) as im:im.resize((side,side),Image.Resampling.LANCZOS).save(preview,quality=84,method=4)
 with ThreadPoolExecutor(5) as executor:list(executor.map(publish,assets.items()))
 if local:
  # Only expire generated report copies, never the source banks in iterations/.
  for folder in (output,source/'style-data'):
   for file in folder.iterdir():
    if re.fullmatch(r'i[0-9]+-validation-[0-9]+[.]webp',file.name) and file.stem not in assets:
     file.unlink()
    elif re.fullmatch(r'[0-9]+[.]json([.]gz)?',file.name) and int(file.name.split('.')[0]) not in active:
     file.unlink()
 print(len(results),'batches',len(assets),'distinct programs')
if __name__=='__main__':stage(Path(sys.argv[1])/'dist/generator-search')
