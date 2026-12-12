from style_report import *
from style import evaluate
import subprocess
here=Path(__file__).parent
def trial(i,control,name,recipe):
 make(i,control,name,detail=recipe,detailBase=114 if control==114 else 115)
 p=root/'iterations'/str(i)
 b=study(control)
 (p/'control.json').write_text(json.dumps([{k:r[k] for k in ['run','program','seed','split','choices','edits','exploratory','candidates']} for r in b]))
 subprocess.run(['node',here/'finish.mjs',str(i),str(control)],check=True)
 evaluate(i,prepared=True)
if __name__=='__main__':
 for arg in sys.argv[1:]:
  i=int(arg)
  if i==116:trial(i,109,'Expand sparse structures',dict(sparse='distance'))
  if i==117:trial(i,109,'Texture sparse structures',dict(sparse='patina'))
  if i==118:trial(i,109,'Texture soft gradients',dict(soft='patina'))
  if i==119:trial(i,109,'Distort distance gradients',dict(sparse='distort'))
  if i==120:trial(i,109,'Break up regular rings',dict(radial='cut'))
  if i==121:trial(i,109,'Terrace distance gradients',dict(sparse='steps'))
  if i==122:trial(i,109,'Warp soft gradients',dict(soft='cut'))
  if i==123:trial(i,109,'Textured distance wash',dict(sparse='wash'))
  if i==124:trial(i,109,'Offset ring contours',dict(radial='offset'))
  if i==125:
   selected=next(m for m in json.loads((root/'detail-grid.json').read_text()) if m.get('selected'))
   trial(i,114,'Fresh audit · distance gradients',selected['recipe'])
