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
group(364,'filaments','Oriented fiber spacing',['silk','tuft'],351)
group(366,'orbit','Julia cardioid offset',['inside','outside'],351)
group(368,'trail','Trail sensing',['long','short'],351)
group(370,'chemistry','Reaction rates',['worms','dense'],351)
replicate(372,365,352)
group(373,'filaments','Oriented fiber spacing',['woven'],351)
replicate(374,373,352)
group(375,'filaments','Fiber direction and overlap',['comb','brush','sweep'],351)
for i in range(375,378):replicate(i+3,i,352)
group(387,'structure','Flow and surface structure',['eddies','plumes','lace','loops','tide','pools'],351)
group(393,'striation','Terrain octave spacing',['crag','silt'],351)
group(395,'perspective','Graded gyroid',['taper','pinch','bend'],351)
replicate(398,390,352)
group(399,'lightShape','Relief light profile',['satin','glints','smoothPearl','smoothEdge'],351)
replicate(403,391,352)
replicate(404,402,352)
group(405,'structure','Pigment transport',['dry','wash','veins','stain','flecks'],351)
group(410,'lightShape','Cell relief',['cellFill','cellGlaze','cellLow','cellMatte','cellRim'],351)
replicate(417,413,352)
group(420,'lightShape','Matte cell refinement',['cellDiffuse','cellVelvet','cellSoft','cellSharp','cellLift'],351)
replicate(425,423,352)
replicate(426,421,352)
group(427,'lightShape','Steep matte cells',['cellFold'],351)
replicate(428,427,352)
group(429,'lightShape','Soft highlights and fill',['cellChalk','cellSilk','cellIvory','cellStone','cellHaze'],351)
replicate(434,429,352)
group(435,'lightShape','Cell slope and fill',['cellPorcelain','cellSlate','cellQuartz','cellMist','cellBisque'],351)
replicate(440,430,352)
group(441,'lightShape','Cell highlight width',['cellBloom','cellGesso','cellPearl','cellDusk','cellFlint'],351)
replicate(448,441,352)
replicate(449,437,352)
group(450,'lightShape','Diffuse highlight limits',['cellFlat','cellWide','cellMuted','cellOpal','cellGloss'],351)
if __name__=='__main__':
 for i in map(int,sys.argv[1:]):sweep(i,parents[i])
