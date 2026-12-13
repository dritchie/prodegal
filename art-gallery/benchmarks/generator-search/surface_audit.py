"""Independent 512-seed comparison using frozen probabilities."""
import json, subprocess, sys
from pathlib import Path
from style_report import config,jumps
import math
here=Path(__file__).parent

def control(path,base=352,start=12893001):
 path.mkdir(parents=True)
 recipe=dict(config(base),evaluationStart=start,fixedPriorAudit=True,subsets=[])
 (path/'config.json').write_text(json.dumps(recipe))
 subprocess.run([sys.executable,here/'run.py',path/'config.json',path,'0','512'],check=True)

def check(path,trial):
 import os
 from style_report import bank,compare,interval,metrics
 from prior_objective import WEIGHTS
 variant=path/str(trial)
 subprocess.run(['node',here/'surface_audit.mjs',path,variant,str(trial)],check=True)
 subprocess.run([sys.executable,here/'run.py',variant/'config.json',variant,'0','512','--prepared'],check=True)
 dirs=[path,variant]
 subprocess.run(['node',here/'graph_diversity.mjs',*[os.path.relpath(d,'art-gallery/dist/generator-search/iterations') for d in dirs]],check=True)
 subprocess.run([sys.executable,here/'diversity.py',*dirs],check=True)
 control=bank(str(path))
 edits=bank(str(variant))
 assert len(control)==512 and edits.keys()<=control.keys()
 a=list(control.values())
 b=list((control|edits).values())
 m=compare(b,a)
 base=json.loads((path/'config.json').read_text())['iteration']
 cost=math.log2((129+jumps(int(trial)))/(129+jumps(base)))
 m['net']-=cost
 result=dict(before=metrics(a)['score'],after=m['score'],nodes=m['nodes'],changed=len(edits),
             beforeNodes=metrics(a)['nodes'],libraryCost=cost,interval=[x-cost for x in interval(b,a)],net=m['net'],retention=m['retention'],
             joint=m['net']+sum(w*(m['retention'][k]-1) for k,w in WEIGHTS.items()))
 if int(trial)>=581:
  from aesthetics import evaluate,compare_styles
  original=evaluate(a)
  result['priorShare']=original['share'].tolist()
  result['priorLeaders']=original['leaders'].tolist()
  result['aesthetic']=compare_styles(b,a,dict(m,referenceNodes=result['beforeNodes']))
 print(result)
 (variant/'comparison.json').write_text(json.dumps(result,indent=2))

def pairs(directory,trial,destination):
 """Show all affected draws in seed order, including score regressions."""
 import base64,io
 from PIL import Image
 from style_report import bank
 before=bank(str(directory))
 after=bank(str(directory/str(trial)))
 def image(row):
  with Image.open(Path(row['run'])/row['image']) as im:
   buf=io.BytesIO()
   im.save(buf,format='WEBP',quality=92)
  return 'data:image/webp;base64,'+base64.b64encode(buf.getvalue()).decode()
 items=[]
 for seed,r in after.items():
  s=before[seed]
  items.append(dict(seed=seed,family=r['choices']['field'],nodes=str(s['nodes'])+' → '+str(r['nodes']),
   delta=r['artclip']-s['artclip'],a=s['artclip'],b=r['artclip'],left=image(s),right=image(r)))
 html="""<!doctype html><meta charset=utf-8><meta name=viewport content="width=device-width,initial-scale=1">
<title>Surface study · Fresh seeds</title>
<style>body{margin:3vw;color:#e6ebed;background:#111416;font:16px system-ui}main{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(500px,100%),1fr));gap:24px}section{display:grid;grid-template-columns:1fr 1fr;gap:4px}header{grid-column:1/-1;padding:6px 0}strong{float:right}img{display:block;width:100%;cursor:zoom-in}dialog{padding:0}dialog img{width:min(90vw,90vh);cursor:zoom-out}p,span{color:#b1c3cb}select{background:#242c32;color:inherit;border:1px solid #647685;border-radius:5px;padding:9px}</style>
<h1>Surface study · 512 fresh seeds</h1>
<p>352 on the left, 447 on the right. Only changed pairs are shown. Click for a larger image.</p>
<select id="sort" aria-label="Order"><option value="seed">Seed order</option><option value="gain">Largest gain first</option><option value="loss">Largest loss first</option></select>
<select id="family" aria-label="Family"><option value="">All sources</option></select>
<p id="total"></p><main></main><dialog><img alt="Selected render"></dialog>
<script>const rows=ITEMS;
const sortBy=document.querySelector('#sort'),filter=document.querySelector('#family'),modal=document.querySelector('dialog');
for(const name of [...new Set(rows.map(r=>r.family))].sort())filter.add(new Option(name,name));
function draw(){
 const list=rows.filter(r=>!filter.value||filter.value===r.family);
 list.sort((a,b)=>sortBy.value==='seed'?a.seed-b.seed:(a.delta-b.delta)*(sortBy.value==='loss'?1:-1));
 document.querySelector('#total').textContent=list.length+' pairs · ArtiCLIP';
 document.querySelector('main').innerHTML=list.map(r=>`<section><header>${r.seed} · ${r.family} · ${r.nodes} nodes<strong>${r.delta>=0?'+':''}${r.delta.toFixed(2)}</strong></header><img src="${r.left}" alt="Baseline"><img src="${r.right}" alt="Candidate"><span>${r.a.toFixed(2)}</span><span>${r.b.toFixed(2)}</span></section>`).join('');
}
document.querySelector('main').onclick=e=>{if(e.target.tagName==='IMG'){modal.firstChild.src=e.target.src;modal.showModal()}};
modal.onclick=()=>modal.close();sortBy.onchange=filter.onchange=draw;draw()</script>"""
 base=json.loads((directory/'config.json').read_text())['iteration']
 destination.write_text(html.replace('352 on the left',str(base)+' on the left').replace('ITEMS',json.dumps(items)).replace('447 on the right',str(trial)+' on the right'))

if __name__=='__main__':
 directory=Path(sys.argv[1]).resolve()
 if '--prepared' not in sys.argv:control(directory,*map(int,sys.argv[3:]))
 check(directory,sys.argv[2])
 pairs(directory,sys.argv[2],directory/sys.argv[2]/'pairs.html')
