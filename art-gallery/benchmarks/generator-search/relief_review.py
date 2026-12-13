"""Build a self-contained comparison of the edited rows only."""
from aesthetics import evaluate,NAMES
from style_report import study,root
from style_metrics import path
from PIL import Image
from io import BytesIO
from base64 import b64encode
from pathlib import Path
import sys,numpy as np

labels=['836 · Relief','857 · Palette','858 · Pigment','859 · Flow','860 · Print','861 · Wash']
flame='--flame' in sys.argv
first=862 if flame else 857
if flame:labels=['836 · Original','862 · Front only','863 · Flame only','864 · Poster','865 · Flow','866 · Haze']
trials={
 '--prints':([965,995,1001,1009,1010],[969,999,1005,1012,1013],['Baseline','Arches','Alternating','Carving','Assortment']),
 '--mixes':([965,995,1002,1015,1016,1017],[969,999,1006,1018,1019,1020],['Baseline','Arches','Arches + mosaic','Selective','Open triangles','Open + mosaic']),
 '--paper':([965,977,978,979,980],[969,981,982,983,984],['Original','Arcade','Growth','Weave','Strata']),
 '--tones':([965,985,986,987,988],[969,989,990,991,992],['Original','Arcade','Links','Mosaic','Source print']),
 '--ink':([965,993,994,995,996],[969,997,998,999,1000],['Original','Arcade','Mosaic','Arches','Tiling']),
 '--variety':([905,931,963,965,971,973],[906,934,967,969,974,976],['Baseline','Collection','Ink','Mixed relief','Lit folds','Sparse']),
 '--materials':([931,953,954,955,956,957],[934,958,959,960,961,962],['Flat print','Low relief','Deep relief','Stepped relief','Hatching','Brush']),
 '--space':([931,937,938,939,940],[934,941,942,943,944],['Collection','Reserve','Panels','Framing','Contrast']),
 '--collection':([905,931,932,933],[906,934,935,936],['Original','Collection','Posters','Inlay']),
 '--shapes':([905,907,908,909,910],[906,911,912,913,914],['Original','Fold','Tiling','Arches','Orbit']),
 '--shapes2':([905,915,916,917,918],[906,919,920,921,922],['Original','Portal','Hinge','Window','Flat portal']),
 '--finishes':([905,923,924,925,926],[906,927,928,929,930],['Original','Cut paper','Block print','Hatching','Brush']),

 '--routes':([883,899,900,903,905],[884,901,902,904,906],['Engraving','Selective','Broad','Ridge guard','Ring guard']),
 '--edges':([883,893,894,895],[884,896,897,898],['Engraving','Contours','Drypoint','Dotted print']),
 '--marks':([883,885,886,887,888],[884,889,890,891,892],['Engraving','Stipple','Hatching','Cut paper','Short strokes']),
 '--mist':([835,879,881],[836,880,882],['Original','Diffuse veil','Translucent veil']),
 '--fine':([835,883],[836,884],['Relief','Engraving']),
 '--fields':([835,867,868,869],[836,870,871,872],['Original','Engraving','Brush','Pigment']),
 '--etched':([835,873,874],[836,875,876],['Original','Etching','Woodcut']),
 '--reserve':([835,877],[836,878],['Original','Dark ground'])
}
trial=next((v for flag,v in trials.items() if flag in sys.argv),None)
if trial:
 dev,rep,labels=trial
 sets=[study(i)+study(j) for i,j in zip(dev,rep)]
 ix=[j for j,r in enumerate(sets[1]) if r['run']==(dev if j<512 else rep)[1]]
 if '--variety' in sys.argv or '--mixes' in sys.argv:
  ix=[j for j,r in enumerate(sets[0]) if any(s[j]['id']!=r['id'] for s in sets[1:])]
else:
 sets=[study(i) for i in [836,*range(first,first+5)]]
 ix=[j for j,r in enumerate(sets[1]) if r['run']==first]
 assert len(ix)==(15 if flame else 32)
ix.sort(key=lambda j:-sets[0][j]['artclip'])
data=[]
for k,s in enumerate(sets):
 rows=[s[j] for j in ix]
 assert all(r['seed']==sets[0][j]['seed'] and (not k or (('--variety' in sys.argv or '--mixes' in sys.argv) and r['id']==sets[0][j]['id']) or r['run']==((dev if j<512 else rep)[k] if trial else first-1+k)) for r,j in zip(rows,ix))
 w=evaluate(rows)['membership']
 scores=np.array([r['artclip'] for r in rows])
 print(labels[k],round(scores.mean(),2),round(scores.max(),2),sum(scores>=65),sum(scores>=70),round(np.mean([r['nodes'] for r in rows]),1),np.bincount(w.argmax(1),minlength=5))
 data.append((rows,w,scores))
html=['''<!doctype html><meta charset=utf-8><title>After relief</title>
<style>body{margin:2vw;background:#16181b;color:#eee;font:15px system-ui;min-width:860px}header{position:sticky;top:0;background:#16181b;padding:14px 0}div{display:grid;grid-template-columns:repeat(6,1fr);gap:8px}img{width:100%;cursor:zoom-in}figure{margin:0}figcaption{color:#bbc6ce}select{font:inherit;margin-bottom:12px}dialog{background:#111;border:0}dialog img{width:min(85vh,85vw);cursor:zoom-out}dialog::backdrop{background:#000c}</style>
<h1>After relief</h1>32 high-scoring sculptural originals from 836. Each row shares its field and palette. Captions show ArtiCLIP, nodes and strongest classifier estimate. Click an image to enlarge.
<header><select aria-label="Sort descending by score" onchange="Array.from(document.querySelectorAll('section')).sort((a,b)=>b.dataset.s.split(',')[this.value]-a.dataset.s.split(',')[this.value]).forEach(e=>document.body.append(e));scrollTo(0,0)">''']
html.extend(f'<option value="{k}">Highest {n}</option>' for k,n in enumerate(labels))
html.append('</select><div>'+''.join(f'<b>{n}</b>' for n in labels)+'</div></header><dialog onclick="this.close()"></dialog><script>document.onclick=e=>{if(e.target.closest("figure")){let d=document.querySelector("dialog");d.replaceChildren(e.target.closest("figure").querySelector("img").cloneNode());d.showModal()}}</script>')
sheet=Image.new('RGB',(600,100*len(ix)))
for t,j in enumerate(ix):
 changed=any(s[j]['sha256']!=sets[0][j]['sha256'] for s in sets[1:])
 html.append('<section data-change="'+str(int(changed))+'" data-s="'+','.join(str(x[t]) for _,_,x in data)+f'"><h3>Seed {sets[0][j]["seed"]}</h3><div>')
 for k,(rows,w,x) in enumerate(data):
  r=rows[t];p=w[t]
  im=Image.open(path(r)).convert('RGB')
  sheet.paste(im.resize((100,100)),(100*k,100*t))
  buf=BytesIO();im.save(buf,'WEBP',quality=92)
  extra=''
  if '--mist' in sys.argv:
   audit=np.load(Path(sys.argv[4])/f'prompt-{(dev if j<512 else rep)[k]}.npz')
   extra=f"<br>Atmospheric {p[4]:.0%} → {audit['dual'][j%512,4]:.0%}"
  html.append(f"""<figure><img loading="lazy" alt="{r['id']}" src="data:image/webp;base64,{b64encode(buf.getvalue()).decode()}"><figcaption>{x[t]:.2f} · {r['nodes']} nodes<br>{NAMES[p.argmax()]} {max(p):.0%}{extra}</figcaption></figure>""")
 html.append('</div></section>')
page=''.join(html)
if trial:
 page=page.replace('After relief','Field treatments').replace('repeat(6,',f'repeat({len(labels)},').replace('32 high-scoring sculptural originals from 836. Each row shares its field and palette.',f'{len(ix)} matched changes across both blocks of the {rep[0]} generator. Development {dev}, replication {rep}.')
if '--materials' in sys.argv:
 page=page.replace('Field treatments','Relief and mark studies').replace('Click an image','Low and deep relief light the continuous field. Stepped relief lights the flat print itself. Click an image')
if '--routes' in sys.argv:
 page=page.replace('</select>', '''</select> <label><input type="checkbox" checked onchange="document.querySelectorAll('section[data-change=&quot;0&quot;]').forEach(e=>e.hidden=this.checked)"> Show only seeds with changes</label>''').replace('<section data-change="0"', '<section hidden data-change="0"')
if '--mist' in sys.argv:page=page.replace('Click an image','Arrows compare original and two-prototype Atmospheric probabilities on the same image. Click an image')
if flame:page=page.replace('After relief','Inside the flame').replace('32 high-scoring sculptural originals from 836. Each row shares its field and palette.', '15 sculptural originals from 836. Compare the isolated layers and three alternative treatments.')
Path(sys.argv[1]).write_text(page)
sheet.save(sys.argv[2],quality=92)
