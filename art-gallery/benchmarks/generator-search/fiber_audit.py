"""Fresh conditional check of broad fibers. Run from the project root."""
import json
import os
from pathlib import Path
import subprocess
import sys
import numpy as np

def run(i, directory):
    config = json.loads(Path(f'art-gallery/dist/generator-search/iterations/{i}/config.json').read_text())
    config.setdefault('libraryPriors', {}).pop('field', None)
    config.update(sourceMode='fixed', fixedSource='gabor', evaluationStart=9197811,
                  optimizePriors=True, preserveRadialMass=False, styleDelta=False)
    directory.mkdir(parents=True)
    path = directory / 'config.json'
    path.write_text(json.dumps(config))
    subprocess.run([sys.executable, Path(__file__).with_name('run.py'), path, directory, '0', '96'], check=True)

def read(directory):
    rows = json.loads((directory / 'manifest.json').read_text())['rows']
    scores = json.loads((directory / 'artclip-scores.json').read_text())['results']
    by_id = {r['id']: r['score'] for r in scores}
    assert len(rows) == len(scores) == 96
    assert all(r['choices']['field'] == 'gabor' for r in rows)
    return rows, np.array([by_id[r['id']] for r in rows])

def compare(a,b):
    rows,x = read(a)
    other,y = read(b)
    for r,s in zip(rows, other, strict=True):
        assert all(r[k] == s[k] for k in ('seed','choices','nodes'))
    delta = y-x
    print('Means', x.mean(), y.mean(), 'gain', delta.mean(), 'wins', (delta>0).sum())
    print('Paired interval', np.quantile(np.random.default_rng(26).choice(delta,(10000,96)).mean(axis=1), [.025,.975]))
    return rows,other,delta

def report(a, b, path):
    """Portable paired inspection, including failures. No external assets."""
    import base64
    import io
    from PIL import Image
    rows,other,delta=compare(a,b)
    def preview(file):
        with Image.open(file) as im:
            buf=io.BytesIO()
            im.save(buf,format='WEBP',quality=87)
        return 'data:image/webp;base64,'+base64.b64encode(buf.getvalue()).decode()
    cards=[]
    for j,(r,s,d) in enumerate(zip(rows,other,delta)):
        seed=r['seed']
        broad=((seed*0x27d4eb2d)&0xffffffff)/4294967296<.75
        style=r['choices'].get('marks') or r['choices']['appearance']
        cards.append(f"""<article data-index="{j}" data-delta="{d}" data-broad="{int(broad)}">
        <h2>{seed} · {style} <b>{d:+.2f}</b></h2>
        <a href="{preview(a/r['image'])}"><img alt="Original"></a><a href="{preview(b/s['image'])}"><img alt="Broad"></a>
        <p>75% mix uses {'broad' if broad else 'original'} · {r['nodes']} nodes</p></article>""")
    path.write_text("""<!doctype html><meta charset=utf-8><meta name=viewport content="width=device-width, initial-scale=1">
<title>Gabor fiber study</title><style>
body{background:#111416;color:#f3f5f6;font:16px system-ui;margin:3vw}main{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(440px,100%),1fr));gap:22px}
h2{font-size:16px}b{float:right;color:#accecb}p{color:#bbc5ca}img{width:49%;cursor:zoom-in}a+a{margin-left:2%}
select,button{padding:9px;color:inherit;background:#202631;border:1px solid #495261;border-radius:6px}dialog{padding:0;background:#16191a}dialog img{width:min(80vw,80vh);display:block;cursor:zoom-out}
</style><h1>Gabor fibers · 96 paired seeds</h1>
<p>Original on the left, broad on the right. Signed values show the change in ArtiCLIP. Click an image to enlarge it.</p>
<select id="order" aria-label="Sort"><option value="index">Seed order</option><option value="gain">Largest gain</option><option value="loss">Largest loss</option></select>
<label><input type=checkbox id="mix"> Only changed in the 75% mix</label><main>"""+''.join(cards)+"""</main>
<dialog><img alt="Enlarged artwork"></dialog><script>
const grid=document.querySelector('main'),cards=[...grid.children],modal=document.querySelector('dialog');
for(const a of grid.querySelectorAll('a')){
 a.firstChild.src=a.href;
 a.onclick=e=>{e.preventDefault();modal.firstChild.src=a.href;modal.showModal()}
}
modal.onclick=()=>modal.close();
function render(){
 const key=order.value;
 cards.sort((a,b)=>key==='index'?a.dataset.index-b.dataset.index:(a.dataset.delta-b.dataset.delta)*(key==='loss'?1:-1));
 grid.replaceChildren(...cards.filter(c=>!mix.checked||c.dataset.broad==='1'))
}
order.onchange=mix.onchange=render;
</script>""")

def separation(a,b):
    # Use all 96 for nearest neighbors, since the standard report uses
    # only the first 48 for cohorts smaller than 512.
    here=Path(__file__).parent
    paths=[str(p.resolve()) for p in (a,b)]
    refs=[os.path.relpath(p,'art-gallery/dist/generator-search/iterations') for p in paths]
    subprocess.run(['node',here/'graph_diversity.mjs',*refs],check=True)
    subprocess.run([sys.executable,here/'diversity.py',*paths],check=True)
    rows,_,delta=compare(a,b)
    features=np.array([np.load(p/'visual-descriptors.npz')['emb'] for p in (a,b)])
    for rate in (0,.25,.5,.75,1):
        use=np.array([((r['seed']*0x27d4eb2d)&0xffffffff)/2**32<rate for r in rows])
        e=features[use.astype(int),np.arange(len(rows))]
        distances=1-e@e.T
        np.fill_diagonal(distances,np.inf)
        print(rate,use.sum(),(delta*use).mean(),np.median(distances.min(axis=1)))

if __name__ == '__main__':
    root = Path(sys.argv[1])
    for i in (352,372):
        run(i, root / str(i))
    report(root/'352', root/'372',root/'fiber-study.html')

    separation(root/'352',root/'372')
