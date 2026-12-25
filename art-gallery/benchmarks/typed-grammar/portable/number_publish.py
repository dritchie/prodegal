"""Publish only local experiment metrics and review images from the nightly GPU mirror."""
from pathlib import Path
import json,shutil
here=Path(__file__).resolve().parent
root=here.parents[2]/'dist/graph-numbers/data'
src=here/'runtime/mirrors/kalachakra/training/numbers'
def publish():
    if not src.is_dir():return
    root.mkdir(parents=True,exist_ok=True)
    summary={}
    for p in [src/'progress.json',src/'split.json',*src.glob('*/test.json'),*src.glob('*/result.json')]:
        if p.is_file():summary[str(p.relative_to(src))]=json.loads(p.read_bytes())
    for folder in ['byte','bins','fourier','mixture','paired']:
        d=src/folder
        imgs=[]
        for p in sorted(d.glob('*.png'),key=lambda p:int(p.stem)):
            target=root/(folder+'-'+p.name)
            if not target.exists():
                tmp=target.with_suffix('.tmp')
                shutil.copyfile(p,tmp);tmp.replace(target)
            imgs.append(target.name)
        summary[folder]=imgs
    tmp=root/'numbers.tmp'
    tmp.write_text(json.dumps(summary))
    tmp.replace(root/'numbers.json')
if __name__=='__main__':publish()

def publish_training():
    source=src.parent/'mixture-v1/progress.json'
    if source.exists():
        root.mkdir(parents=True,exist_ok=True)
        tmp=root/'pretrain.tmp'
        tmp.write_bytes(source.read_bytes())
        tmp.replace(root/'pretrain.json')
