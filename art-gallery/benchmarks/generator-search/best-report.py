"""Prepare every output of a gallery candidate for independent review."""
import json,sys,subprocess
from pathlib import Path
from PIL import Image
from hue_counts import stats,root

def prepare(version,page):
    run=f'best-{version}-{page}'
    folder=root/run
    files=[]
    seen=set()
    for i in range(64):
        if (root/'STOP').exists():raise SystemExit(2)
        p=folder/f'{i:02}.png'
        with Image.open(p) as im:
            assert im.size==(900,900)
            im.verify()
        graph=json.loads(p.with_suffix('.json').read_text())
        meta=graph['lineage']
        assert meta['kind']=='keeper-forest'
        slot=meta['gallery']
        assert (slot['revision'],slot['page'],slot['index'])==(version,page,i)
        assert meta['seed'] not in seen
        seen.add(meta['seed'])
        files.append(str(p))
    for start in [0,32]:
        dest=folder/f'panel-{start:02}.jpg'
        if not dest.exists():
            temp=dest.with_suffix('.part.jpg')
            subprocess.run(['montage',*files[start:start+32],'-tile','8x4','-geometry','198x198+2+2','-background','#161615',str(temp)],check=True)
            temp.replace(dest)
    stats(run)
if __name__=='__main__':prepare(int(sys.argv[1]),int(sys.argv[2]))
