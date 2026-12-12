"""Paired single-path trials, relative to the single-direction grammar."""
from tune import *
pairs=[
 ('nib','Hatch width',.21,.33),
 ('slope','Hatch slope',.65,4.8),
 ('orbit','Ring placement','asymmetric','broad'),
 ('waveform','Wave profile','interference','long'),
 ('carrier','Gabor structure','ribbon','sparse'),
 ('jump-haze','Soft fields','crest','cutPaper'),
 ('jump-rippleLight','Wave and cell relief','bend','taper'),
]
parents={}
for j,(key,title,*values) in enumerate(pairs):
 for k,v in enumerate(values):
  i=228+j*2+k
  tests[i]=(f'{title} · {v}',key,v)
  parents[i]=226
def repeat(i,source,base=227):
 title,key,value=tests[source]
 tests[i]=(title+' · replication',key,value)
 parents[i]=base
repeat(242,234)
repeat(243,237)
for i,v in enumerate([.11,.16],244):
 tests[i]=(f'Wave accent · {v}','waveform',v)
 parents[i]=226
repeat(246,244)
repeat(247,245)
for j,(key,label,values) in enumerate([
 ('period','Gyroid scale',[.64,1.35]),
 ('sites','Cell count',[7,32]),
 ('bands','Shape bands',[14,44]),
 ('jump-plates','Ring relief',['bend','taper']),
 ('jump-islands','Pigment relief',['crest','cutPaper'])]):
 for k,v in enumerate(values):
  i=248+j*2+k
  tests[i]=(f'{label} · {v}',key,v)
  parents[i]=245
repeat(258,251,247)
repeat(265,256,258)
for j,(key,label,values) in enumerate([
 ('cellRange','Variable cell count',[32,52]),
 ('waveRange','Variable wave spacing',[.18,.4])]):
 for k,v in enumerate(values):
  i=274+j*2+k
  tests[i]=(f'{label} · {v}',key,v)
  parents[i]=251
for j,(key,label,values) in enumerate([
 ('terrainMass','Terrain frequency and detail',[.42,1.6]),
 ('ringPitch','Ring spacing',[.72,1.65]),
 ('jump-mist','Atmospheric movement',['bend','taper'])]):
 for k,v in enumerate(values):
  i=278+j*2+k
  tests[i]=(f'{label} · {v}',key,v)
  parents[i]=251
repeat(284,275,258)
for j,(key,label,values) in enumerate([
 ('glazeDepth','Glaze concentration',[.45,1.45]),
 ('inkRhythm','Contour spacing and width',[.68,1.25]),
 ('softSpecular','Curved surface highlights',[10,55]),
 ('waveBend','Wave modulation range',[.22,.45]),
 ('cellSpacing','Material-dependent cell spacing',[1.15,1.5])]):
 for k,v in enumerate(values):
  i=287+j*2+k
  tests[i]=(f'{label} · {v}',key,v)
  parents[i]=275
if __name__=='__main__':
 for i in map(int,sys.argv[1:]):sweep(i,parents[i])
