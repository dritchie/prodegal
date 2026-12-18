"""Generate disjoint shortlists for visual inspection before freezing study 02."""
from pathlib import Path
from itertools import combinations
import os,json,zipfile,io
import numpy as np
from PIL import Image,ImageDraw

pool=Path(os.environ['POOL'])
data=np.load(pool/'features.npz')
ids=data['ids'].tolist()
x,p,s=(data[k] for k in ('x','p','scores'))
style=p.argmax(1)
print(np.bincount(style),s.min(),s.max())
z=zipfile.ZipFile(pool/'images.zip')
def seed(k):
    if k.startswith('rl'):
        step,index=map(int,k[2:].split('-'))
        if step>=700:return 'eval'+str(index)
    if k.startswith('v'):return k.split('-')[-1]
    return k
families=np.array([seed(k) for k in ids])
def sheet(groups,name):
    page=Image.new('RGB',(4*300,((len(groups)+3)//4)*72),'#333333')
    draw=ImageDraw.Draw(page)
    for i,g in enumerate(groups):
        left=i%4*300
        y=i//4*72
        draw.text((left,y+22),str(i),fill='white')
        for j,k in enumerate(g):
            im=Image.open(io.BytesIO(z.read(ids[k])))
            page.paste(im.resize((67,67)),(left+25+68*j,y))
    page.save(pool/(name+'.jpg'),quality=94)

def shortlist():
    distance=1-x@x.T
    cost=distance+.05*np.abs(p[:,None,:]-p[None,:,:]).sum(2)
    invalid=(distance<.025)|(families[:,None]==families[None,:])|(style[:,None]!=style[None,:])
    cost[invalid]=10
    taken=set()
    groups=[]
    for mode,n in [('matched',9),('style',13)]:
        for label in range(5):
            candidates={}
            for i in np.where(style==label)[0]:
                allowed=cost[i]<1
                if mode=='matched':allowed&=abs(s-s[i])<=2.5
                close=np.where(allowed)[0]
                close=close[cost[i,close].argsort()[:11]]
                for a,b,c in combinations(close,3):
                    g=tuple(sorted([int(i),int(a),int(b),int(c)]))
                    if g in candidates:continue
                    span=max(s[i],s[a],s[b],s[c])-min(s[i],s[a],s[b],s[c])
                    if mode=='matched' and span>2.5:continue
                    if mode=='style' and span<=2.5:continue
                    d=[cost[i,a],cost[i,b],cost[i,c],cost[a,b],cost[a,c],cost[b,c]]
                    if max(d)>1:continue
                    candidates[g]=sum(d)/6+max(d)*.45
            count=0
            for g in sorted(candidates,key=candidates.get):
                if taken.intersection(g):continue
                taken.update(g)
                groups.append(dict(mode=mode,style=label,ids=[ids[j] for j in g]))
                count+=1
                if count==n:break
            print(mode,label,count,len(groups))
    (pool/'shortlist.json').write_text(json.dumps(groups))
    sheet([[ids.index(k) for k in g['ids']] for g in groups],'review')
if __name__=='__main__':shortlist()
