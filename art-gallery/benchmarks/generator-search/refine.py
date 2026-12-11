from style_report import *
from style import evaluate
def run(i,control,name,recipe):
 make(i,control,name,finish=recipe)
 p=root/'iterations'/str(i)
 b=study(control) if control!=110 else list(bank(110).values())
 (p/'control.json').write_text(json.dumps([{k:r[k] for k in ['run','program','seed','split','choices','edits','exploratory','candidates']} for r in b]))
 import subprocess
 subprocess.run(['node',Path(__file__).parent/'finish.mjs',str(i),str(control)],check=True)
 evaluate(i,prepared=True)
if __name__=='__main__':
 for item in sys.argv[1:]:
  i=int(item)
  if i==101:run(i,97,'Fine contours on smooth fields',dict(soft='incise'))
  if i==102:run(i,97,'Shallow curl on smooth fields',dict(soft='weather'))
  if i==103:run(i,97,'Grazing light on smooth fields',dict(soft='light'))
  if i==104:run(i,97,'Grazing light on relief',dict(relief='light'))
  if i==105:run(i,97,'Fine contours on relief',dict(relief='incise'))
  if i==106:run(i,97,'Self-warp smooth fields',dict(soft='echo'))
  if i==107:run(i,97,'Self-warp relief',dict(relief='echo'))
  if i==108:run(i,97,'Stronger relief shadows',dict(relief='rake'))
  if i==111:run(i,110,'Fresh audit · selected field edits',config(109)['finish'])
  if i==112:run(i,97,'Bloom around graphic marks',dict(hatch='halo',contours='halo'))
  if i==113:run(i,97,'Space graphic marks further apart',dict(hatch='space',contours='space'))
