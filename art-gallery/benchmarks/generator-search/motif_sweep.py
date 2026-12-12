"""Paired graph rewrites on the variable-cell library."""
from tune import tests, sweep
import sys

parents={}
def group(first,key,title,values,base=275):
 for i,v in enumerate(values,first):
  tests[i]=(f'{title} · {v}','motif-'+key,v)
  parents[i]=base

def replicate(i,source,base=284):
 title,key,v=tests[source]
 tests[i]=(title+' · replication',key,v)
 parents[i]=base

group(297,'cellNetwork','Cell boundaries',['native','broad'])
group(299,'inoculate','Reaction seed',['tiles','cells','branches','fracture'])
group(303,'tilePaths','Guided tiles',['lace','open'])
group(305,'flowLines','Flow strokes',['ribbon','tangent'])

group(307,'rings','Skeleton bands',['strata','grain'])
group(309,'ornament','Boundary ornament',['bevel','etch'])
group(311,'tileTubes','Tile relief',['tubes','bands'])
group(313,'quiet','Negative space',['opening','sweep','islands'])
group(316,'localGrain','Grain placement',['valley','crest','edge'])
group(319,'refract','Gradient refraction',['facets','glass'])
replicate(321,297)
replicate(322,298)
replicate(323,303)
replicate(324,304)
replicate(331,311)
replicate(332,310)
group(337,'stream','Guided flow',['shelter','edge'],333)
group(339,'blankInk','Reserved ground',['break','margin'],333)
group(341,'seedMap','Reaction geometry',['waves','shapes','branches'],333)
group(344,'inlay','Inlaid relief',['bands'],333)
group(345,'tileBend','Tile deformation',['bend','taper'],333)
group(347,'polish','Lit refraction',['facets','glass'],333)
replicate(349,319)
replicate(350,320)
group(355,'lensDepth','Refraction steps',[3,6],351)
group(357,'lensScale','Refraction sites',[6,32],351)
group(359,'tubeWidth','Tile path width',[.014,.022],351)
group(361,'tubeGrid','Tile path grid',[7,10],351)
replicate(363,361,352)
if __name__=='__main__':
 for i in map(int,sys.argv[1:]):sweep(i,parents[i])
