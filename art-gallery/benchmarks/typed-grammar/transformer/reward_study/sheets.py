from dataset import *
from PIL import Image,ImageDraw
work.mkdir(parents=True,exist_ok=True)
def ordered(r):
    return [r['best']]+[k for k in r['images'] if k not in [r['best'],r['worst']]]+[r['worst']]
folder=work
a,c=([r for r in train if r['version']==v] for v in (2,3))
test=blind
(folder/'truth.json').write_text(json.dumps(test))
def sheet(items,path):
 im=Image.new('RGB',(804,200*len(items)),'#333333')
 d=ImageDraw.Draw(im)
 for j,(key,imgs) in enumerate(items):
  d.text((4,200*j+90),str(key),fill='white')
  for h,k in enumerate(imgs):
   im.paste(Image.open(root/(k+'.webp')),(24+195*h,200*j))
 im.save(folder/path)
for i in range(4):sheet([(j+1,test[j]['images']) for j in range(i*8,i*8+8)],f'blind{i}.png')
for i in range(2):sheet([(j+1,ordered(r)) for j,r in enumerate(rng.sample([a,c][i],6))],f'train{i}.png')
sheet([(j+1,r['images']) for j,r in enumerate(rng.sample([q for q in rows if q['split']=='train' and q['reason']=='reject'],4))],'reject.png')
