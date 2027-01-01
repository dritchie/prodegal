"""Prepare unnamed panels of complete draws, in their original page order."""
from pathlib import Path
import json,os,random,sys
from PIL import Image

root=Path('../../dist/atelier/runs')
def prepare(new,page,previous,offset,code):
 if (root/'STOP').exists():raise SystemExit(2)
 target=root/f'comparison-{new}'/str(page)
 pair=[f'best-{new}-{page}',f'best-{previous}-{offset+page}']
 random.Random(code+page).shuffle(pair)
 for letter,run in zip('AB',pair):
  src=root/run
  dst=target/letter
  dst.mkdir(exist_ok=True,parents=True)
  for file in ['panel-00.jpg','panel-32.jpg',*[f'{i:02}.png' for i in range(64)]]:
   if (root/'STOP').exists():raise SystemExit(2)
   with Image.open(src/file) as im:
    if file.endswith('.png'):assert im.size==(900,900)
    im.verify()
   if not (dst/file).exists():os.link(src/file,dst/file)
   assert os.path.samefile(dst/file,src/file)
  print(letter,run)
 key=target/'order.json'
 order=dict(zip('AB',pair))
 if key.exists():assert json.loads(key.read_text())==order
 else:key.write_text(json.dumps(order))

if __name__=='__main__':prepare(*map(int,sys.argv[1:]))
