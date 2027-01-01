"""Check whether separate hues remain visible across broad areas."""
from hue_counts import root,hues
from pathlib import Path
import numpy as np
from PIL import Image
import json,sys
# Statistics only. Full-resolution renders supply the original comparisons.
snapshot=Path('favorite-study')/'20270101'
dest=snapshot/'color-scale'
dest.mkdir(exist_ok=True)
def measure(file):
    with Image.open(file) as im:
        assert im.size==(900,900)
        rgb=np.asarray(im.convert('RGB'))
    # Same sample as hue_counts plus 30px box averages in display RGB.
    # The latter is a simple proxy for squinting at the composition.
    small=rgb.reshape(30,30,30,30,3).mean(axis=(1,3)).round().astype(np.uint8)
    fine=hues(rgb[3::6,3::6].reshape(-1,3))[0]
    broad=hues(small.reshape(-1,3))[0]
    return dict(pixel=fine,block=broad)
for run in sys.argv[1:]:
    if run=='saved':
        files=[snapshot/f'{i:03}.png' for i in range(len(json.loads((snapshot/'index.json').read_text())))]
    else:
        folders=[run] if not run.isdigit() else [f'best-{run}-{j}' for j in range(3)]
        files=[root/f/f'{i:02}.png' for f in folders for i in range(64)]
    out=dest/run
    out.mkdir(exist_ok=True)
    rows=[]
    for i,file in enumerate(files):
        if (root/'STOP').exists():raise SystemExit(2)
        path=out/f'{i}.json'
        if not path.exists():
            tmp=path.with_suffix('.tmp')
            tmp.write_text(json.dumps(measure(file)))
            tmp.replace(path)
        rows.append(json.loads(path.read_text()))
    fine={i for i,v in enumerate(rows) if v['pixel']>=.05}
    broad={i for i,v in enumerate(rows) if v['block']>=.05}
    print(run,len(rows),'pixel',len(fine),'area',len(broad),'both',len(fine&broad),flush=True)
