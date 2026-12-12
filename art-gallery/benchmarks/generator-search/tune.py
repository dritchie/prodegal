"""Evaluate parameter sweeps on complete paired cohorts, reusing identical renders."""
from detail import *
tests={
 137:('Broader reactions and open hatching','hatch',.55),
 138:('Open hatching · replication','hatch',.55),
 136:('Reaction centers · replication','reaction',12),
 130:('Seed more reaction centers','reaction',64),
 131:('Seed fewer, broader centers','reaction',12),
 132:('Low side light on soft fields','softLight',.24),
 133:('High diffuse light on soft fields','softLight',.76),
 134:('Shallow wave relief','waveLight',4),
 135:('Steep wave relief','waveLight',22),
 126:('Broad contour spacing','contours',.47),
 127:('Fine contour spacing','contours',1.55),
 128:('Open hatching','hatch',.55),
 129:('Dense hatching','hatch',1.6),
}
def sweep(i,control=119):
 name,key,value=tests[i]
 make(i,control,name,subsets=[],tune=config(control)['tune'] if key=='singlePass' else {**config(control).get('tune',{}),key:value},detailBase=control)
 p=root/'iterations'/str(i)
 (p/'control.json').write_text(json.dumps([{k:r[k] for k in ['run','program','seed','split','choices','edits','exploratory','candidates']} for r in study(control)]))
 subprocess.run(['node',here/'finish.mjs',str(i),str(control),key],check=True)
 evaluate(i,prepared=True)
for j,(key,label,values) in enumerate([
 ('gabor','Gabor carrier frequency',[2,8]),
 ('fluid','Fluid vortex count',[3,12]),
 ('deposition','Deposition drop count',[3,17]),
 ('shapes','Shape coordinate scale',[.65,1.85]),
 ('waves','Wave modulation',[.2,1.45])]):
 for k,v in enumerate(values):tests[139+2*j+k]=(f'{label} · {v}',key,v)
tests[149]=("Lower Gabor carrier · replication","gabor",2)
tests[150]=("Larger shapes · replication","shapes",.65)
controls={149:138,150:138,**dict.fromkeys(range(139,149),137),136:125,137:131,138:136}
if __name__=='__main__':
 for arg in sys.argv[1:]:sweep(int(arg),controls.get(int(arg),119))
