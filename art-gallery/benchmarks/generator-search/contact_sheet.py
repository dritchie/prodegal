import sys,json
from pathlib import Path
from PIL import Image,ImageDraw
root=Path('art-gallery/dist/generator-search');i=sys.argv[1];p=root/'iterations'/i
m=json.loads((p/'manifest.json').read_text());s={r['id']:r['score'] for r in json.loads((p/'artclip-scores.json').read_text())['results']};rs=[r for r in m['rows'] if r['split']==(sys.argv[2] if len(sys.argv)>2 else 'validation')][:20]
out=Image.new('RGB',(1000,900),'#151b20');d=ImageDraw.Draw(out)
for j,r in enumerate(rs):
 image=p/r['image']
 if not image.exists():image=Path('/private/tmp/prodegal-search/raw-images')/i/r['image']
 im=Image.open(image).convert('RGB');im.thumbnail((200,200));x=(j%5)*200;y=(j//5)*225;out.paste(im,(x,y));d.text((x+4,y+202),f"{r['id']}  {s[r['id']]:.1f} / {r['nodes']}n",fill='white')
f=Path('/private/tmp/prodegal-search')/f'contact-{i}.jpg';out.save(f,quality=92);print(f)
