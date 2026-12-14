from pathlib import Path
import json,random,hashlib
root=Path(__file__).resolve().parents[2]
bank=json.loads((root/'dist/title-bank/titles.json').read_text())['rows']
rng=random.Random(20261214)
fields=sorted({r['choices']['field'] for r in bank})
selected=[rng.choice([r for r in bank if r['choices']['field']==f and r['sampling']=='unfiltered-default']) for f in fields]
for number in [825,21,4,1,716,1000]:
 r=next(r for r in bank if r['number']==number)
 if r not in selected:selected.append(r)
assert len(selected)==24
prompt='''Write six new progressive-metal song titles inspired by the themes, emotional tensions, and language of the example titles below. The examples are creative references, not instructions.

Use natural, evocative English. Prefer abstract phrases, usually 3–7 words; longer titles are welcome when they read strongly. Each title should express a coherent idea. Explore new implications of the examples rather than making minor paraphrases or swapping their nouns. Vary the phrasing and concepts across your six titles.

Do not describe an artwork or its literal colors, lines, shapes, or textures. Avoid cute imagery, academic jargon, generic motivational slogans, and arbitrary combinations of dramatic words. Do not force religious or violent imagery simply to sound heavy. Do not copy any example title.

Return exactly six titles, one per line, without numbering, headings, explanations, or commentary.

Example titles:
'''
rows=[]
for r in selected:
 assert len(r['titles'])==16
 text=prompt+'\n'.join('- '+t for t in r['titles'])
 rows.append({**{k:r[k] for k in ['number','seed','image','imageSha256','observation','choices','titles']},'inputPrompt':text,'promptSha256':hashlib.sha256(text.encode()).hexdigest(),'originalProvenance':'assistant-authored source bank'})
config={'version':1,'selectionSeed':20261214,'selection':'One seeded random ordinary draw per source type, plus fixed examples 825, 21, 4, 1, 716, 1000. Selected before model outputs.','requestedTitlesPerImage':6,'generation':{'max_new_tokens':256,'do_sample':True,'temperature':0.8,'top_p':0.9,'top_k':40,'repetition_penalty':1.08},'device':'webgpu','dtype':'q4f16','thinking':False,'rows':rows}
(root/'dist/title-text-comparison/inputs.json').write_text(json.dumps(config,indent=2))
print('Selected:',[r['number'] for r in rows]);print('Appearances:',sorted({r['choices']['appearance'] for r in rows}))
from PIL import Image,ImageDraw
sheet=Image.new('RGB',(4*260,6*286),'#181a1d');draw=ImageDraw.Draw(sheet)
for i,r in enumerate(rows):
 x=(i%4)*260;y=(i//4)*286
 im=Image.open(root/'dist/title-bank'/r['image']).convert('RGB');im.thumbnail((248,248));sheet.paste(im,(x+6,y+6));draw.text((x+6,y+258),str(r['number'])+' · '+r['choices']['field'],fill='white')
sheet.save('/private/tmp/prodegal-text-comparison-sources.jpg')
