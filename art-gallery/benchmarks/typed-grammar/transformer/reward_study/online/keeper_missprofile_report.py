from keeper_opbias_report import *
from keeper_opaudit import attach
out=out.parent/'keeper-missprofile'
out.mkdir(exist_ok=True)
data=np.load(out.parent/'keeper-selectreplay/inputs.npz')
for key in ['s','y','val','te','blind']:np.testing.assert_array_equal(data[key],globals()[key])
leader,later,files=[data[k] for k in ['leader','later','files']]
models={'Original':s,'Peak agree':anchor,'Experiment 165':leader}
neg=val[~y[val]]
rows=[]
cache=np.load(out.parent/'keeper-flowlift/inputs.npz')
base,flow,near=[cache[k] for k in ['base','flow','near']]
models['178']=base
ev=np.r_[val,te,blind]
prior=np.load(out.parent/'keeper-flowrings/inputs.npz')
ring,cand=prior['ring'],prior['cand']
ref=val[cand[val]]
allowed=cand&(ring<=np.quantile(ring[ref],.9))
bend=np.load(out.parent/'keeper-flowbend/inputs.npz')['bend']
lift=allowed&(bend>=np.median(bend[ref]))
z=base+.25*lift
models['182']=z
p=enc['parts'].reshape(-1,5,2).sum(1)
u=(p-p[val].mean(0))/p[val].std(0)
html=header+'<h1>183 · Where the coherence lift misses</h1><p>Diagnostic only. Group medians before the 182 curvature lift. Near means within 0.25 logits below zero under 165. Encoder contributions standardized on selection. Hard misses originally below 26.9%. Reused labels and retrospective equal FP.</p>'
sheet=Image.new('RGB',(800,640))
groups=[]
for name,j in [('Review',blind),('Survey',te)]:
    for label,mask in [('All misses',y&(base<0)),('Near keepers',y&near),('Near negatives',~y&near),('Lifted keepers',y&lift),('Lifted negatives',~y&lift)]:
        i=j[mask[j]]
        if not len(i):continue
        row=[name,label,len(i),int((s[i]<-1).sum()),int(cand[i].sum()),int(allowed[i].sum()),*[round(float(np.median(a[i])),3) if np.isfinite(a[i]).all() else '-' for a in [base,mean,std,u[:,0],u[:,1],u[:,1]-u[:,0],flow[:,0],flow[:,1]]]]
        rows.append(row)
        print(row)
        if (name,label) in [('Review','Near keepers'),('Review','Lifted negatives'),('Survey','Lifted keepers'),('Survey','Lifted negatives')]:groups.append((name+' '+label,i))
html+=table(['Set','Group','N','Hard','Coherent','Pass rings','Logit','Light','Contrast','TIPS','SigLIP','Difference','Flow 3','Flow 9'],rows)
for n,(label,ix) in enumerate(groups):
    html+=f'<h2>{label}</h2><article>'
    for col,i in enumerate(ix[np.argsort(-base[ix])]):
        path=paths[i-blind[0]] if i>=blind[0] else files[i]
        if col<5:sheet.paste(Image.open(out.parent/path).resize((160,160)),(160*col,n*160))
        html+=f'<div><a href="{path}"><img src="{path}"></a>{expit(base[i]):.1%} → {expit(z[i]):.1%} · flow {flow[i,0]:.2f}</div>'
    html+='</article>'
sheet.save(out/'review.jpg')
for name,j in [('Review',blind),('Survey',te)]:
    scores=[[k,*result(v,j)] for k,v in models.items()]
    print(scores)
    html+=f'<h2>{name}</h2>'+table(['Model','Hits','Gained','Lost','FP','Bias only','Equal FP','Hard'],scores)
(out.parent/(out.name+'.html')).write_text(html+'</html>')
attach(out,models,'182')
