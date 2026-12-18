"""Count coverage and cross-family preferences in completed blind studies."""
import json, subprocess
from pathlib import Path
import numpy as np

def family_report(base,root,studies):
    report=[]
    for study in studies:
        step=study['step']
        name=study.get('study',f'blind{step}')
        d=base/name
        plan=json.loads((d/'plan.json').read_text())
        rows=json.loads((root/f'online-{name}/results.json').read_text())
        seq=[]
        cache={}
        for g in plan:
            for file in g['files']:
                batch,i=file.rsplit('-',1)
                if batch not in cache:cache[batch]=json.loads((d/(batch+'.json')).read_text())['ids']
                seq.append(cache[batch][int(i)])
        codes=json.loads(subprocess.check_output(['node','online/trend_decode.mjs'],input=json.dumps(seq).encode()))
        flags=np.array([int('=map_hyperbolic(' in c)+2*int('=map_wallpaper(' in c) for c in codes]).reshape(len(plan),4)
        counts=dict(step=step,study=name,ranked=0,all=0,none=0,mixed=0,allRanked=0,noneRanked=0,hyperOnly=0,wallOnly=0,mappedWins=0,cross=0,within=0,sameSourceWins=0,sameSource=0,unmapped=0,updatedWithin=0)
        for r,f in zip(rows,flags,strict=True):
            kind='all' if f.all() else 'mixed' if f.any() else 'none'
            counts[kind]+=1
            if not r['best']:continue
            counts['ranked']+=1
            counts['allRanked']+=int(kind=='all')
            counts['noneRanked']+=int(kind=='none')
            counts['hyperOnly']+=int((f==1).all())
            counts['wallOnly']+=int((f==2).all())
            b,w=[r['images'].index(r[k]) for k in ('best','worst')]
            m,n=[i for i in range(4) if i not in (b,w)]
            for a,z in [(b,w),(b,m),(b,n),(m,w),(n,w)]:
                if f[a] and f[z]:
                    counts['within']+=1
                    if 'updated' in r:counts['updatedWithin']+=int(r['updated'][a]<r['updated'][z])
                elif f[a] or f[z]:
                    counts['cross']+=1
                    counts['mappedWins']+=int(f[a]>0)
                    if r['current'][a]==r['current'][z]:
                        counts['sameSource']+=1
                        counts['sameSourceWins']+=int(f[a]>0)
                else:counts['unmapped']+=1
        assert counts['within']+counts['cross']+counts['unmapped']==study['updated']['pairs']
        report.append(counts)
    return report
if __name__=='__main__':
    root=Path('../../../../dist/graph-training/rloo')
    for r in family_report(Path('online'),root,json.loads((root/'feedback.json').read_text())['studies']):
        print(*r.values())
    print(*r.keys())
