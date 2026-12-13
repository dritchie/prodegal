"""Standalone contact sheet for matched layout and treatment trials."""
from base64 import b64encode
from pathlib import Path
import json, subprocess, sys
from style_report import study, root
from aesthetics import evaluate, NAMES

def build(out):
    cards=[]
    for base,start in [(836,848),(835,843)]:
        sets=[study(i) for i in [base,*range(start,start+5)]]
        membership=[evaluate(rows)['membership'] for rows in sets]
        for j,rows in enumerate(zip(*sets,strict=True)):
            if rows[1]['run']!=start:continue
            assert len({r['seed'] for r in rows})==1
            path=lambda r:root/'iterations'/str(r['run'])
            seed=json.loads((path(rows[1])/rows[1]['program']).read_text())['genome']['seed']
            js="import {plan} from './"+str(root)+"/source/modular.mjs';console.log(JSON.stringify(plan("+str(seed)+",'mixed')))"
            plan=json.loads(subprocess.check_output(['node','--input-type=module','-e',js]))
            cards.append(f"""<section data-layout="{plan['name']}"><h3>{plan['name'].title()} · seed {rows[0]['seed']} · control {base}</h3><div>""")
            for k,r in enumerate(rows):
                p=membership[k][j]
                selected=k and ['sculptural','painterly','illustrative','graphic','atmospheric'][k-1]==plan['style']
                image=b64encode((path(r)/r['image']).read_bytes()).decode()
                cards.append(f"""<figure class="{'pick' if selected else ''}"><img loading="lazy" src="data:image/png;base64,{image}" alt="{r['id']}"><figcaption>{r['artclip']:.2f} · {r['nodes']} nodes<br>{NAMES[p.argmax()]} {max(p):.0%}</figcaption></figure>""")
            cards.append('</div></section>')
    out.write_text("""<!doctype html><meta charset=utf-8><title>Layout studies</title>
<style>body{background:#121417;color:#eee;font:15px system-ui;margin:3vw}header{position:sticky;top:0;background:#121417;padding:10px 0}div{display:grid;grid-template-columns:repeat(6,1fr);gap:9px}figure{margin:0;min-width:0}img{width:100%;cursor:zoom-in}figcaption{padding:6px;color:#bbb}.pick{outline:2px solid #7dcbb9}select{font:inherit;margin-bottom:15px}dialog{background:#121417;border:none}dialog img{width:min(80vw,80vh);cursor:zoom-out}dialog::backdrop{background:#000b}</style>
<h1>One layout, five treatments</h1>95 matched seeds. The control uses its original geometry. Teal outlines mark the layout-aware choice in 853 or 854. Captions give ArtiCLIP, node count and the classifier’s strongest style estimate. Click to enlarge.
<header><select aria-label="Layout" onchange="document.querySelectorAll('section').forEach(s=>s.hidden=this.value && s.dataset.layout!==this.value);scrollTo(0,0)"><option value="">All layouts</option>""" + ''.join(f'<option>{n}</option>' for n in ['streets','facets','folds','islands','estuary'])+"""</select><div><b>Control</b><b>Sculptural</b><b>Painterly</b><b>Illustrative</b><b>Graphic</b><b>Atmospheric</b></div></header><dialog onclick="this.close()"></dialog><script>document.onclick=e=>{if(e.target.closest('figure') && e.target.tagName==='IMG'){let d=document.querySelector('dialog');d.replaceChildren(e.target.cloneNode());d.showModal()}}</script>"""+''.join(cards))

if __name__=='__main__':build(Path(sys.argv[1]))
