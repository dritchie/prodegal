"""Check joins on the actual 900 grid, with no changes to the mapping or drawings.

Find adjacent pixels whose source coordinates differ by over a tenth of
the frame. Compare their RGB steps to steps on the same scanline at +/- 5.
Sample every 19th row and column, since seam length isn't the outcome.
"""
from pathlib import Path
from collections import defaultdict
from subprocess import check_output
from PIL import Image
import numpy as np
import sys,json
r=Path('../../dist/atelier/runs')
def stop():
    if (r/'STOP').exists():raise SystemExit(2)
program="""
import {spatialMap} from '../../dist/spatial-transforms.js'
import fs from 'node:fs'
const r='../../dist/atelier/runs/'
const input=JSON.parse(fs.readFileSync(0))
for(const cfg of input){
 if(fs.existsSync(r+'STOP'))process.exit(2)
 const f=spatialMap({mode:'wallpaper',...cfg})
 const steps=[],size=900
 for(const vertical of [0,1])for(let a=8;a<size;a+=19){
  let prev
  for(let b=0;b<size;b++){
   const i=vertical?a:b,j=vertical?b:a
   const xy=f((i+.5)/size-.5,(j+.5)/size-.5)
   if(b>=6&&b<size-5&&Math.hypot(xy[0]-prev[0],xy[1]-prev[1])>.10)
    steps.push([j,i,vertical,1-vertical])
   prev=xy
  }
 }
 console.log(JSON.stringify(steps))
}
"""
def read(name):
    return json.loads((r/(name+'.json')).read_text())['lineage']['mapping']
def evaluate(names):
    configs=[read(f'{names[0]}/{i:02}') for i in range(64)]
    for folder in names[1:]:
        assert configs==[read(f'{folder}/{i:02}') for i in range(64)]
    stop()
    lines=check_output(['node','--input-type=module','-e',program],input=json.dumps(configs).encode()).splitlines()
    assert len(lines)==64
    for folder in names:
        measures=defaultdict(list)
        for i,(config,line) in enumerate(zip(configs,lines)):
            stop()
            points=np.asarray(json.loads(line))
            group=config['group']
            if len(points)==0:
                measures[group].append((i,0,0,0))
                continue
            y,x,dy,dx=points.T
            with Image.open(r/folder/f'{i:02}.png') as im:
                assert im.size==(900,900)
                rgb=np.asarray(im.convert('RGB'),dtype=np.int16)
            def jump(d):
                left=rgb[y+d*dy,x+d*dx]
                right=rgb[y+(d-1)*dy,x+(d-1)*dx]
                return np.abs(left-right).max(1)
            a=jump(0)
            flank=np.concatenate([jump(-5),jump(5)])
            values=(i,len(y),round(float(a.mean()),3),round(float(flank.mean()),3))
            measures[group].append(values)
            if i in (1,5,14,15,17):print(folder,group,values)
        for group,items in sorted(measures.items()):
            print(folder,group,'count',len(items),'no jump',sum(n==0 for _,n,_,_ in items),
                  'medians',np.median(np.array(items)[:,1:],0).round(2),
                  'strongest',sorted(items,key=lambda p:p[2]-p[3],reverse=True)[:3])
if __name__=='__main__':evaluate(sys.argv[1:] or ['brocadeAll','brocadeCut'])
