import json, re, html
from pathlib import Path
src=Path(__file__).resolve().parent
base=src.parent
dist=base.parents[1]/'dist'
out=dist/'title-themes'
out.mkdir(exist_ok=True)
rows=json.loads((dist/'title-bank/titles.json').read_text())['rows']
split={n:k for k,v in json.loads((base/'split.json').read_text())['splits'].items() for n in v}
themes={}
for i in range(1,4):
    for line in (base/f'theme{i}.txt').read_text().splitlines():
        if not line.strip():continue
        num,t=line.split(' ',1)
        assert num not in themes and 4<=len(t.split())<=25,line
        themes[num]=t.strip()
assert set(map(int,themes))==set(range(1,1001))
assert len(set(themes.values()))==1000
def norm(s):return re.sub(r'\W','',s.lower())
assert not set(map(norm,themes.values())).intersection(norm(t) for r in rows for t in r['titles'])
(src/'themes.json').write_text(json.dumps(themes,indent=2)+'\n')
page="""<!doctype html><meta charset=utf-8><meta name=viewport content="width=device-width, initial-scale=1"><title>Artwork themes</title>
<style>body{background:#111216;color:#eee;font:16px/1.5 system-ui;margin:4% auto;max-width:1000px;padding:0 4%}section{display:flex;align-items:start;gap:24px;padding:24px 0;border-top:1px solid #393a40}img{width:22%}article{flex:1}p{font:22px/1.35 Georgia;margin:8px 0 16px}small,summary{color:#efbe8a}summary{cursor:pointer}ul{columns:2;padding:0;list-style:none}li{break-inside:avoid}input{padding:12px;background:#23252b;color:white;border:1px solid #666;border-radius:6px;margin:18px 0;width:65%}@media(max-width:680px){ul{columns:1}section{display:block}img{width:55%}}</style>
<h1>Artwork themes</h1>Each sentence interprets the shared idea in 16 titles. Only the 800 training artworks contribute theme examples.<br>
<input type=search placeholder="Search themes or enter an artwork number"> <span>1,000 artworks</span>"""
for r in rows:
    n=r['number']
    assert (dist/'title-bank'/r['image']).exists()
    page+=f"""<section id="a{n}"><img loading=lazy alt="Artwork {n}" src="../title-bank/{r['image']}"><article><small>{n} · {split[n]}</small><p>{html.escape(themes[str(n)])}</p><details><summary>Original 16 titles</summary><ul>"""+''.join('<li>'+html.escape(t)+'</li>' for t in r['titles'])+'</ul></details></article></section>'
page+="""<script>document.querySelector('input').oninput=e=>{
let q=e.target.value.trim().toLowerCase(),n=0
for(let s of document.querySelectorAll('section')){
let show=/^[0-9]+$/.test(q)?s.id==='a'+q:s.querySelector('p').textContent.toLowerCase().includes(q)
s.style.display=show?'':'none'
if(show)n++
}
document.querySelector('span').textContent=n+' matches'
}</script>"""
(out/'index.html').write_text(page)
