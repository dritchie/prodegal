"""Replay only whole, disjoint source substitutions. No score-based routing."""
from style_report import config,study,compare,bank
from quality import make

def route(i,name,base,sources,rules):
 tune=config(base)['tune'].copy()
 seen=set()
 for source in sources:
  assert config(source)['detailBase']==base
  assert not seen.intersection(bank(source))
  seen.update(bank(source))
  tune.update(config(source)['tune'])
 make(i,base,name,detailBase=base,subsets=[[s,[]] for s in sources],tune=tune,motifRules=rules)

if __name__=='__main__':
 for j,(name,rule) in enumerate([
  ('Shaded cells',dict(styles=['texture','relief'],rate=1)),
  ('Half of cellular sources',dict(rate=.5)),
  ('Occasional facets',dict(rate=.33)),
 ]):
  for k,(base,source) in enumerate([(275,297),(284,321)]):
   route(325+j*2+k,name+(' · replication' if k else ''),base,[source],{'motif-cellNetwork':rule})

def combine(i,base,cells,tiles,refract=None):
 sources=[cells,tiles]
 rules={'motif-cellNetwork':dict(rate=.5)}
 if refract is not None:
  sources.append(refract)
  rules['motif-refract']=dict(rate=.25)
 name='Faceted cells and tile relief'+(' with occasional refraction' if refract else '')
 route(i,name+(' · replication' if base==284 else ''),base,sources,rules)

if __name__=='__main__':
 combine(333,275,297,311)
 combine(334,284,321,331)
 combine(351,275,297,311,319)
 combine(352,284,321,331,349)

if __name__=='__main__':
 # Keep fine contour and hatch silhouettes intact. No per-image decisions.
 for i,base,source in [(382,351,365),(383,352,372)]:
  rules={**config(base)['motifRules'],'motif-filaments':dict(rate=1,styles=['relief','texture','flow'])}
  route(i,'Broad fibers for shading and flow'+(' · replication' if i==383 else ''),base,[source],rules)
 for i,base,source in [(384,351,365),(385,352,372)]:
  rules={**config(base)['motifRules'],'motif-filaments':dict(rate=.75)}
  route(i,'Three quarters broad fibers'+(' · replication' if i==385 else ''),base,[source],rules)

if __name__=='__main__':
 for i,base,pigment,light in [(415,351,391,402),(416,352,403,404)]:
  route(i,'Pigment edges and grazing light'+(' · replication' if i==416 else ''),
        base,[pigment,light],config(base)['motifRules'])
 for i,base,pigment,light in [(418,351,391,413),(419,352,403,417)]:
  route(i,'Pigment edges and matte cells'+(' · replication' if i==419 else ''),
        base,[pigment,light],config(base)['motifRules'])
 for i,base,pigment,light in [(446,351,391,430),(447,352,403,440)]:
  route(i,'Pigment edges and soft cell highlights'+(' · replication' if i==447 else ''),
        base,[pigment,light],config(base)['motifRules'])

if __name__=='__main__':
 route(484,'Selective relief and refraction',446,[457,459,473],config(446)['motifRules'])
 route(485,'Selective relief and refraction · replication',447,[467,465,477],config(447)['motifRules'])

if __name__=='__main__':
 route(494,'Sculpted surfaces and chromatic ground',446,[457,459,473,480,482],config(446)['motifRules'])
 route(495,'Sculpted surfaces and chromatic ground · replication',447,[467,465,477,486,488],config(447)['motifRules'])
 for i,base,changes in [(502,446,[457,459,473,480,492]),(503,447,[467,465,477,486,493])]:
  rules={**config(base)['motifRules'],'motif-inkGround':dict(rate=.75)}
  route(i,'Mixed paper and broad lighting'+(' · replication' if i==503 else ''),base,changes,rules)

def limit_current(i,base,source,fields):
 title='Refraction on '+' and '.join(fields)+(' · replication' if base==503 else '')
 make(i,base,title,detailBase=base,subsets=[[source,fields]],tune=config(source)['tune'],
      gates={**config(base).get('gates',{}),'motif-current':fields})

if __name__=='__main__':
 for j,fields in enumerate([['waves','terrain'],['terrain'],['waves']]):
  limit_current(521+2*j,502,519,fields)
  limit_current(522+2*j,503,520,fields)

if __name__=='__main__':
 for j,field in enumerate(['terrain','waves']):
  for base,source in [(502,531),(503,534)]:
   make(535+2*j+(base-502),base,'Broad facets on '+field+(' · replication' if base==503 else ''),
        detailBase=base,subsets=[[source,[field]]],tune=config(source)['tune'],
        gates={**config(base).get('gates',{}),'motif-variedLens':[field]})

def carve_routes(first,title,sources,fields):
 for j,source in enumerate(sources):
  base=config(source)['detailBase']
  make(first+j,base,title+' · '+config(source)['name'],detailBase=base,
       subsets=[[source,fields]],tune=config(source)['tune'],
       gates={**config(base).get('gates',{}),'motif-carve':fields})

if __name__=='__main__':
 bounded=['growth','fracture','branches','julia','cells','shapes']
 carve_routes(549,'Branching and bounded forms',[539,544],bounded+['reaction'])
 carve_routes(551,'Preserve reaction gradients',[539,544,540,545],bounded)
 carve_routes(565,'Distance on periodic fields',[542,547],['gyroid','radial','waves'])

if __name__=='__main__':
 for j,field in enumerate(['waves','gyroid']):
  for k,source in enumerate([567,571]):
   base=config(source)['detailBase']
   make(577+2*j+k,base,'Five tones on '+field+(' · replication' if k else ''),
        detailBase=base,subsets=[[source,[field]]],tune=config(source)['tune'],
        gates={**config(base).get('gates',{}),'motif-printStudy':[field]})
