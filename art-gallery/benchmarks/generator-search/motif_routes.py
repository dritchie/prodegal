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
