"""Paired changes to actual library priors, with radial probability locked."""
from tune import *
plans=[
 [('terrain','ridged',.28)],
 [('waves','branches',.23)],
 [('fluid','reaction',.55),('growth','reaction',.4)],
 [('gyroid','cells',.36)],
 [('gabor','physarum',.5),('deposition','shapes',.5)],
]
def trial(i,base,plan):
 label=', '.join(f'{a} → {b} ({p:.0%})' for a,b,p in plan)
 make(i,base,'Field prior · '+label,detailBase=base,subsets=[],transfers=plan)
 path=root/'iterations'/str(i)
 (path/'control.json').write_text(json.dumps([{k:r[k] for k in ['choices','seed','split']} for r in study(base)]))
 subprocess.run(['node',here/'prior_trial.mjs',str(i)],check=True)
 evaluate(i,prepared=True)
if __name__=='__main__':
 for i in map(int,sys.argv[1:]):trial(i,251 if i<264 else 258,plans[(i-259)%5])
