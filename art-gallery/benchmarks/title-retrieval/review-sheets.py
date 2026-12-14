"""Render blinded top-one proposals beside every held-out query. No method key read."""
from pathlib import Path
from PIL import Image,ImageDraw,ImageFont
import json,textwrap
root=Path(__file__).resolve().parent
rows=json.loads((root/'blind.json').read_text())
assets=root.parents[1]/'dist/title-retrieval'
out=Path('/private/tmp/prodegal-title-blind');out.mkdir(exist_ok=True)
font=ImageFont.truetype('/System/Library/Fonts/Supplemental/Arial.ttf',19)
for start in range(0,len(rows),8):
 sheet=Image.new('RGB',(1280,1120),'#17191e');d=ImageDraw.Draw(sheet)
 for j,row in enumerate(rows[start:start+8]):
  x=j%2*640;y=j//2*280;im=Image.open(assets/row['image']);sheet.paste(im,(x,y))
  d.text((x+266,y+6),str(row['seed']),font=font,fill='#c5cddd')
  for k,c in enumerate(row['candidates']):
   text=c['label']+': '+c['title'];wrapped='\n'.join(textwrap.wrap(text,31));d.multiline_text((x+266,y+43+k*70),wrapped,font=font,fill='white',spacing=4)
 sheet.save(out/f'{start//8}.jpg',quality=95)
print(out)
