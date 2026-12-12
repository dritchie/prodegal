"""Search structural alternatives on separate source/style groups."""
from tune import *
rounds=[
 ('plain','vortex','veins'),
 ('contours','undercut','tarnish'),
]
for j,(group,*ops) in enumerate(rounds):
 for k,op in enumerate(ops):
  i=151+2*j+k
  tests[i]=(f'{group.title()} · {op}',f'jump-{group}',op)
  controls[i]=137
def add(i,base,group,op,label):
 tests[i]=(label,'jump-'+group,op)
 controls[i]=base
add(155,137,'contours','partial','Half-rate sculpted contour grounds')
add(156,138,'contours','partial','Sculpted grounds · replication')
def pair(i,base,group,*ops):
 for j,op in enumerate(ops):add(i+j,base,group,op,f'{group.title()} · {op}')
pair(157,155,'hatch','foil','glass')
pair(159,155,'soft','chisel','inlay')
pair(161,155,'ridges','negative','cross')
pair(163,155,'rough','chisel','inlay')
pair(165,155,'complex','negative','cross')
add(167,156,'ridges','negative','Subtract self-warped relief · replication')
pair(170,168,'strata','unscaled','fold')
pair(172,168,'lattice','split','interfere')
pair(174,168,'mist','etched','emboss')
pair(176,168,'ink','lace','braid')
pair(178,168,'rings','slip','torn')
add(180,169,'strata','unscaled','Omit normalization · replication')
add(181,169,'strata','fold','Fold the difference · replication')
add(182,170,'complex','raw','Self-warp difference on irregular textures')
add(183,180,'complex','raw','Irregular texture difference · replication')
add(186,169,'ink','braid','Braided ink · replication')
add(187,169,'rings','slip','Ridge-displaced rings · replication')
pair(190,188,'clouds','veil','frost')
pair(192,188,'shadows','silver','tint')
pair(194,188,'stripped','short','long')
pair(196,188,'rock','fault','facet')
pair(198,188,'pen','bleed','break')
add(200,189,'clouds','veil','Soft difference blend · replication')
add(201,189,'pen','bleed','Contour blending · replication')
add(202,189,'stripped','long','Long displacement · replication')
add(203,189,'pen','break','Contour subtraction · replication')
add(204,189,'clouds','frost','Ridge-folded soft fields · replication')
pair(207,205,'ripples','drift','scrape')
pair(209,205,'plates','scuff','dust')
pair(211,205,'mesh','raw','frost')
pair(213,205,'facets','raw','frost')
pair(215,205,'islands','vortex','dust')
add(217,206,'islands','vortex','Fluid displacement on organic relief · replication')
add(218,206,'mesh','frost','Folded wave and gyroid textures · replication')
add(219,206,'facets','raw','Cell differences · replication')
add(220,206,'facets','frost','Folded cell differences · replication')
add(221,206,'plates','dust','Fine noise on radial relief · combination check')
def subset(i,base,run,fields):
 key=tests[run][1]
 make(i,base,'Self-warp difference · '+', '.join(fields),detailBase=base,tune=config(run)['tune'],gates={key:fields},subsets=[[run,fields]])
if __name__=='__main__':
 for arg in sys.argv[1:]:
  i=int(arg)
  if i in (168,169):subset(i,155+i-168,161 if i==168 else 167,['cells','waves'])
  elif i in (188,189):
   base=i-4;run=177 if i==188 else 186
   make(i,base,'Sculpted grounds, texture differences and braided ink',detailBase=base,tune={**config(base)['tune'],'jump-ink':'braid'},subsets=[[run,[]]])
  elif i in (205,206):
   base=i-17
   runs=[191,198] if i==205 else [204,201]
   make(i,base,'Folded soft fields and blended contours',detailBase=base,tune={**config(base)['tune'],'jump-clouds':'frost','jump-pen':'bleed'},subsets=[[j,[]] for j in runs])
  elif i in (222,223):
   base=i-17
   runs=[210,212,213,215] if i==222 else [221,218,219,217]
   edits={tests[j][1]:tests[j][2] for j in runs}
   make(i,base,'Best follow-up combination'+(' · replication' if i==223 else ''),detailBase=base,tune={**config(base)['tune'],**edits},subsets=[[j,[]] for j in runs])
  else:sweep(i,controls[i])
