from relief import *
import zipfile
target=root/'lighting'
target.mkdir(exist_ok=True)
dest=out/'lighting'
kept=read(dest/'kept.json')
weights=np.load(out/'weights.npz')
def embed(kind,part):
    return norm(np.load(dest/('relief-'+kind+'.npy'))[:,part].astype(float))
tips=embed('TIPS',2)
sig=embed('SigLIP2',0)
names=['TIPS ranking','TIPS binary','TIPS set','SigLIP ranking']
pred=np.stack([(sig if name.startswith('Sig') else tips)@weights[name][:-5] for name in ['TIPS-BT-0','TIPS-binary-0.1','TIPS-set-0.1','SigLIP-BT-0']],axis=1).reshape(-1,2,4)
assert len(pred)==len(kept)
delta=pred[:,0]-pred[:,1]
lookup={x['key']:x for x in data}
status=np.array([lookup[r['key']]['vote'] for r in kept])
trained=np.array([lookup[r['key']]['training'] for r in kept])
with zipfile.ZipFile(dest/'paired.zip') as z:
    for i,k in enumerate(z.namelist()):(target/f'{i}.webp').write_bytes(z.read(k))
def table(head,rows):
    return '<div><table><tr>'+''.join('<th>'+s for s in head.split('|'))+''.join('<tr>'+''.join('<td>'+str(x) for x in row) for row in rows)+'</table></div>'
def pc(x):return f'{100*x:.1f}%'
s="""<!doctype html><meta charset=utf-8><meta name=viewport content="width=device-width,initial-scale=1"><title>Relief lighting</title>
<style>body{background:#1a1b1d;color:#eeeae4;max-width:1050px;margin:4vw auto;padding:0 16px;font:16px/1.55 system-ui}a{color:#91dfd0}h1,h2{font:42px Georgia}h2{font-size:29px;margin-top:40px}p{color:#cbcacf;max-width:820px}div{overflow:auto}table{width:100%;text-align:right;white-space:nowrap;border-collapse:collapse;font-size:14px;font-variant-numeric:tabular-nums}td,th{padding:8px;border-bottom:1px solid #444}td:first-child,th:first-child{text-align:left}section{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,320px),1fr));gap:20px;text-align:center;font-size:14px}img{width:49%;margin-right:1%}small{display:block;color:#abc}b{color:#93e1ce}select{background:#292a2c;border:1px solid #aaa;color:#fff;padding:8px;font:inherit}</style>
<a href="../tips-selection/">Selection results</a> · <a href="/">Gallery</a>
<h1>Which kinds of relief survive?</h1>
<p>Studies 02–06, excluding repeat groups. Material counts include layer and pipeline treatments. Hybrid counts represent the relief combination of two graph branches. Some graphs use both. Presence in a graph need not imply visible lighting. The counts exclude generation metadata and use reachable operations for the simulation.</p>"""
for tr in [False,True]:
    s+='<h2>'+('Training images only' if tr else 'All images shown')+'</h2>'
    rows=[]
    for src in ['Authored generator','Grammar','Epoch 10','RL']:
        part=[x for x in data if x['source']==src and (not tr or x['training'])]
        n,m,b,c=stats(part)
        rows.append([src,n,sum(int(x['a']) for x in part),b,m,c['best'],c['worst'],c['reject']])
    s+=table('Source|Images|Material|Hybrid|Either|Relief best|Relief last|In rejected sets',rows)
s+='<p>A vote on an image containing relief cannot isolate the lighting effect. Rejections count individual images from rejected sets. Training includes both ranked and rejected groups, omitting held-out data and ties.</p><h2>Best of 256</h2><p>2,000 matched pools per source. Each cell shows the share with any relief operation. The sculptural estimate below uses a style classifier and is only a proxy for visible lighting.</p>'
for label,signal in [('Any relief',flags.any(1)),('Hybrid relief',flags[:,1]),('Material relief',flags[:,0]),('Relief and over 50% sculptural probability',flags.any(1)&(np.array([r['p'][0] for r in records])>.5))]:
    s+='<h3>'+label+'</h3>'+table('Pool|All images|'+'|'.join(names),[[('All' if step<0 else f'RL {step}' if step else 'Epoch 10'),pc(signal[ix].mean()),*map(pc,signal[w].mean(0))] for step,ix,w in pools])
s+='<h2>Does turning off material relief improve the score?</h2><p>For 136 eligible hand-designed generator outputs, I rerendered the graph with the original settings and with relief layers changed to plain palette application. I kept pairs whose original matched the prior image within 10 mean absolute RGB levels and whose edit changed at least 3 levels on a 0–255 scale. The retained pairs are a selected sample, not a test of hybrid lighting. Favorite means you picked the original over other artworks. You have not judged the two versions against each other.</p>'
rows=[]
for k,mask in [('All',np.ones(len(delta),bool)),('Outside training',~trained),('Your favorites',status=='best'),('Rejected',status=='reject')]:
    print(k,mask.sum(),(delta[mask]>0).sum(0),np.round(np.median(delta[mask],axis=0),3))
    if mask.any():rows.append([k,mask.sum(),*map(pc,(delta[mask]>0).mean(0))])
s+='<p>Fraction scoring higher with lighting on</p>'+table('Subset|Pairs|'+'|'.join(names),rows)
s+='<h2>Matched images</h2><p>Left is the original treatment. Right is the same graph with plain palette application. The caption counts how many scorers favor lighting. Three share the TIPS encoder.</p><select aria-label="Filter examples" onchange="for(const x of document.querySelectorAll(\'article\'))x.hidden=this.value!==\'all\'&&!x.classList.contains(this.value)"><option value="all">All pairs</option><option value="best">Your favorites</option><option value="outside">Outside training</option><option value="flat">All favor plain</option><option value="lit">All favor lighting</option></select><section>'
for i in sorted(range(len(kept)),key=lambda i:(status[i]!='best',delta[i,0])):
    n=int((delta[i]>0).sum())
    name=' '.join([status[i],'outside' if not trained[i] else 'train','lit' if n==4 else 'flat' if not n else ''])
    s+=f'<article class="{name}"><img src="{2*i}.webp" alt="Relief"><img src="{2*i+1}.webp" alt="Plain"><b>{status[i].capitalize()} · {n}/4 favor lighting</b><small>{kept[i]["key"]} · {"training" if trained[i] else "outside training"}</small></article>'
(target/'index.html').write_text(s+'</section>')
bykey={k:i for i,k in enumerate(keys)}
def subset_result(encoder,vec,reg):
    x=norm(encoder.astype(float))
    def fit(eligible):
        z=np.array([(a,b) for r in train6 for a,b in pairs(r) if eligible(lookup[a]) and eligible(lookup[b])])
        diff=np.array([x[bykey[a]]-x[bykey[b]] for a,b in z])
        w=diff.T@solve(diff@diff.T,reg)
        f=(vec@w).reshape(-1,2)
        gap=f[:,0]-f[:,1]
        return [len(z),int((gap>0).sum()),int((gap[~trained]>0).sum()),int((gap[status=='best']>0).sum()),pc(metrics(held,x@w)[:,0].mean())]
    return [fit(e) for e in [lambda x:True,lambda x:x['source']!='RL' or not x['b'],lambda x:x['source']!='RL']]
summary=[]
for name,encoder,vec,reg in [('TIPS',np.load(d/'TIPS.npy')[:,2],tips,.1),('SigLIP',np.load(d/'SigLIP2.npy')[:,0],sig,1.)]:
    for label,row in zip(['Full','Exclude RL hybrid relief','Exclude RL'],subset_result(encoder,vec,reg)):
        summary.append([name,label,*row])
print(summary)
s=s.replace('<h2>Matched images','<h2>Does removing RL examples help?</h2><p>Refits of ranking-only heads with the same penalty. Any pair touching an excluded image is dropped. Lighting wins count pairs scoring higher with relief. The last column measures ranking accuracy on the original 56 held-out groups. Training size changes too, so differences cannot isolate causation.</p>'+table('Head|Training filter|Pairs|Lit / 77|Lit outside training / 34|Lit favorites / 12|Ranking',summary)+'<h2>Matched images')
(target/'index.html').write_text(s+'</section>')
