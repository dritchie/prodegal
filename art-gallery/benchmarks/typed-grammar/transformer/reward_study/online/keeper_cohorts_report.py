from keeper_opbias_report import *
from keeper_opaudit import attach
out=out.parent/'keeper-cohorts'
out.mkdir(exist_ok=True)
v=enc['parts'][:,7]
res=v-v[val].mean()-(s-s[val].mean())*np.cov(v[val],s[val])[0,1]/np.var(s[val],ddof=1)
res=np.clip(res/res[val].std(),-2,2)
base=anchor.copy()
base[base>0]*=np.exp(-.25*res[base>0])
models={'Original':s,'Peak agree':anchor,'Block 10':base}
import json
from pathlib import Path
arm=np.array([str(o['policy']) for o in json.loads(Path('keeper_e10_live/direct1750-3620/plan.json').read_text())]+['6000 '+['Single','Triple'][j] for j,_ in json.loads(Path('blind6000/key.json').read_text())])
assert np.array_equal(anchor>=0,base>=0)
html=header+"""<h1>Does the score gap vary by generation?</h1>
<p>Relief paint has opposite score gaps across the archives. With Block 10, 24 of 25 highest late scores still feature relief paint. The correction moves a concentric triangle to first place and adds a dense ridged texture. Human hits in the late top 25 drop from 17 to 14. A universal relief penalty risks worsening the early deficit.</p><p>Compare the original model, Peak agree and the image-only SigLIP block 10 correction within each archive and generation policy. Top ranks use one draw in sixty, matching the pooled top 50 fraction. Gaps are differences in mean sigmoid score among human keepers with versus without the node, in percentage points. A dash indicates an absent comparison group. Counts can be small. Policy and graph format vary together. These are descriptive associations from reused reviews, not causal effects.</p>"""
sheet=Image.new('RGB',(800,640))
for j,(name,ids) in enumerate([('Early',np.arange(1500)),('Late',np.arange(1500,3000))]+[(k,np.flatnonzero(arm==k)) for k in np.unique(arm)]):
    i=blind[ids]
    k=ids[keep[ids]]
    n=round(len(ids)/60)
    ranks={label:ids[np.argsort(-z[i])[:n]] for label,z in models.items()}
    html+=f'<h2>{name} · {len(k)} keepers in {len(i)} draws</h2>'+table(['Model','Hits','Gained','Lost','FP','Bias only','Equal FP','Hard',f'Hits in top {n}'],[[label,*result(z,i),sum(keep[ranks[label]])] for label,z in models.items()])
    rows=[]
    for key,m in ops.items():
        row=[key,round(100*m[ids].mean(),1),sum(m[k]),round(100*m[k].mean(),1)]
        for label,z in models.items():
            p=expit(z[blind[k]])
            gap=round(100*(p[m[k]].mean()-p[~m[k]].mean()),1) if 0<m[k].sum()<len(k) else '–'
            row.extend([round(100*m[ranks[label]].mean(),1),gap])
        rows.append(row)
        if key in ['relief treatment','symmetry','dihedral','wallpaper'] and j<2:print(name,row)
    html+=table(['Node','Draw %','K count','K %','Original top %','Gap','Peak top %','Gap','Block top %','Gap'],rows)
    if j<2:
        print(name,[(label,result(z,i),sum(keep[ranks[label]])) for label,z in models.items()])
        for h,label in enumerate(['Peak agree','Block 10']):
            html+=f'<h3>{label}</h3><article>'
            for c,id in enumerate(ranks[label][:5]):
                path=paths[id]
                sheet.paste(Image.open(out.parent/path).resize((160,160)),(160*c,160*(2*j+h)))
                html+=f'<div><a href="{path}"><img src="{path}"></a>{"Keeper" if keep[id] else "Reject"} · {expit(models[label][blind[id]]):.2%}</div>'
            html+='</article>'
sheet.save(out/'review.jpg')
(out.parent/(out.name+'.html')).write_text(html+'</html>')
attach(out,models,'Block 10')
