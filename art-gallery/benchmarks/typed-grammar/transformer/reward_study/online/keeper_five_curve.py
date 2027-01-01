"""Self-contained interactive empirical coverage curves and paired bootstraps."""
import json
import numpy as np

def curves(scores,y,splits):
    content={}
    for title,i in splits:
        n=int((~y[i]).sum())
        original=int((scores['Original'][i][~y[i]]>=0).sum())
        series={}
        for name,z in scores.items():
            pos=np.sort(z[i][y[i]])
            neg=np.sort(z[i][~y[i]])[::-1]
            # Boundary midway between consecutive negatives, as in the tables.
            thresholds=(neg[1:]+neg[:-1])*.5
            series[name]=(len(pos)-np.searchsorted(pos,thresholds[:original*3])).tolist()
        content[title]=dict(series=series,base=original,total=int(y[i].sum()),passes=n)
    return """<h2>Explore the tradeoff</h2>
<p>Choose a review set and move the slider to compare keeper counts at the same number of false positives. Each model gets its own retrospective threshold. The dotted line marks the original model’s false-positive count.</p>
<style>#plot{display:block;max-width:900px}select,input{font:inherit;accent-color:#8ddfc5}select{background:#232e32;color:inherit;border:1px solid #536168;border-radius:5px;padding:6px}#fp{width:min(90%,800px)}#legend{display:flex;flex-wrap:wrap;gap:8px 22px;margin:12px 0}#legend label{cursor:pointer}#counts{max-width:760px}</style>
<label>Review set <select id="review"></select></label><div id="legend"></div>
<svg id="plot" viewBox="0 0 800 322" role="img" aria-label="Keeper hits as false positives increase"></svg>
<div><label for="fp" id="budgetText"></label></div><input type="range" min="1" id="fp">
<section id="counts" aria-live="polite"></section>
<script>
(()=>{
const sets="""+json.dumps(content)+""";
const get=id=>document.getElementById(id),sel=get('review'),slider=get('fp');
for(const name of Object.keys(sets))sel.add(new Option(name,name));
const colors=['#f0f1ee','#9ba5ac','#ef9c77','#eabef5','#65cee4','#eed46d','#77e7ac'];
const names=Object.keys(sets[sel.value].series);
get('legend').innerHTML=names.map((n,j)=>`<label style="color:${colors[j]}"><input type=checkbox checked> ${n}</label>`).join('');
const checks=[...get('legend').querySelectorAll('input')];
function draw(){
 const {series,base,total,passes}=sets[sel.value],k=+slider.value;
 const x=i=>53+713*i/(3*base),y=v=>277-251*v/total;
 let svg='';
 for(let j=0;j<=4;j++){
 const v=Math.round(total*j/4);
 svg+=`<path d="M53 ${y(v)}H766" stroke="#3c4548"/><text x="44" y="${y(v)+5}" text-anchor="end">${v}</text>`;
 }
 for(let j=0;j<=6;j++){
 const v=Math.round(base*j/2);
 svg+=`<text x="${x(v)}" y="299" text-anchor="middle">${v}</text>`;
 }
 svg+=`<text x="53" y="16">Keepers found</text><text x="410" y="320" text-anchor="middle">False positives</text><path d="M${x(base)} 26V277" stroke="#acc0c6" stroke-dasharray="4 5"/><path d="M${x(k)} 26V277" stroke="#fff"/>`;
 let rows='';
 names.forEach((name,j)=>{
 if(!checks[j].checked)return;
 const a=series[name],h=a[k-1],d=h-series.Original[k-1];
 svg+=`<polyline stroke="${colors[j]}" fill="none" stroke-width="2" points="${a.map((v,i)=>x(i+1)+','+y(v)).join(' ')}"/><circle cx="${x(k)}" cy="${y(h)}" r="4" fill="${colors[j]}"/>`;
 rows+=`<tr><td style="color:${colors[j]}">${name}</td><td>${h}</td><td>${d>0?'+':''}${d}</td><td>${(100*h/total).toFixed(1)}%</td><td>${(100*h/(h+k)).toFixed(1)}%</td></tr>`;
 });
 get('plot').innerHTML='<g fill="#d0dadd" font-size="14">'+svg+'</g>';
 get('budgetText').textContent=k+' false positives out of '+passes+' passes';
 get('counts').innerHTML='<table><tr><th>Model</th><th>Hits</th><th>Δ vs original</th><th>Recall</th><th>Precision</th></tr>'+rows+'</table>';
}
function reset(){const b=sets[sel.value].base;slider.max=3*b;slider.value=Math.round(b/2);draw()}
sel.onchange=reset;slider.oninput=draw;checks.forEach(c=>c.onchange=draw);reset()
})();
</script>"""

def paired(scores,y,i,n):
    # Keep the paired image indices. Resample both classes and recompute thresholds.
    rng=np.random.default_rng(4590)
    pos=i[y[i]]
    neg=i[~y[i]]
    def hits(z,p,q):
        top=np.partition(-z[q],[n-1,n],axis=1)
        return (z[p]>=(-.5*(top[:,n-1]+top[:,n]))[:,None]).sum(1)
    results=[]
    for _ in range(20):
        p=rng.choice(pos,(100,len(pos)))
        q=rng.choice(neg,(100,len(neg)))
        results.extend(hits(scores['Specialists'],p,q)-hits(scores['Original'],p,q))
    return np.percentile(results,[2.5,97.5]).round().astype(int).tolist()
