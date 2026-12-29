from pathlib import Path
exec(Path('keeper_density_report.py').read_text().split("z=np.load(d/'density.npz')")[0])
folder=Path('keeper-gmm')
out=root/'keeper-gmm'
out.mkdir(exist_ok=True)
selected=read(folder/'selected.json')
models={'Current MoE':scores['base']}
details={}
for space,choices in selected.items():
   data=np.load(folder/(space+'.npz'))
   table=read(folder/(space+'.json'))
   for name,tag in choices.items():
      label=space+' '+name
      models[label]=data[name]
      details[label]=dict(tag=tag,ap=table[name.split('-')[0]+'-'+tag])
summary={}
for name,s in models.items():
 assert len(s)==offset+3000
 top=np.argsort(-s[-1500:])[:24]+1500
 stats=evaluate(s)
 summary[name]=dict(stats=stats,images=[[images[i],int(y[i])] for i in top],**details.get(name,{}))
 print(name,round(details.get(name,{}).get('ap',0),3),np.round(stats,3),sum(y[top]))
(out/'data.json').write_text(json.dumps(summary))
with (out/'results.csv').open('w') as f:
 w=csv.writer(f);w.writerow(['model','configuration','validation_AP','heldout_AP','random_AP','blind_AP','best64','effective_top50','top50_keeper_rate'])
 for k,v in summary.items():w.writerow([k,v.get('tag'),v.get('ap'),*v['stats']])
with (out/'validation.csv').open('w') as f:
 w=csv.writer(f);w.writerow(['encoder','configuration','validation_AP'])
 for k in selected:
    for tag,v in read(folder/(k+'.json')).items():w.writerow([k,tag,v])
