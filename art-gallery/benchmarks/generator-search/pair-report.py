"""Native inspection and randomized contacts for matched procedural studies."""
import json,sys,random,os,subprocess
from PIL import Image
from hue_counts import root,stats

def prepare(study,one,two,seed):
 out=root/study
 panel=out/'blind'
 panel.mkdir(exist_ok=True,parents=True)
 sides=list('AB'*32)
 random.Random(seed).shuffle(sides)
 rows=[]
 controls={'carve':('keeper-finish','studies'),'light':('keeper-finish','studies'),'reactionTime':('reaction-time','timeStudy'),'distance':('reachable-distance','distanceStudy'),'spacing':('contour-fit','contourStudy'),'levels':('iso-level','levelStudy'),'paintSpan':('material-span','materialStudy')}
 if study in controls or study in ('fiberFrame','aligned','wall'):
  if study=='wall':
   source='import{wallFiles}from "./wallpaper-fit.mjs";console.log(JSON.stringify(wallFiles()))'
   refs=json.loads(subprocess.check_output(['node','--input-type=module','-e',source]))
  elif study=='aligned':
   refs=[('prismPane' if i%2 else 'prismRib')+f'/{i:02}' for i in range(64)]
  elif study=='fiberFrame':
   refs=[('fibersLocal' if i%2 else 'fibersAcross')+f'/{i:02}' for i in range(64)]
  else:
   mod,fn=controls[study]
   script=f'import {{{fn}}} from "./{mod}.mjs";console.log(JSON.stringify({fn}().map(x=>x.id)))'
   refs=json.loads(subprocess.check_output(['node','--input-type=module','-e',script]))
  (root/one).mkdir(exist_ok=True)
  for i,ref in enumerate(refs):
   for ext in ['json','png']:
    orig=root/(ref+'.'+ext)
    dest=root/one/f'{i:02}.{ext}'
    if not dest.exists():os.link(orig,dest)
    assert os.path.samefile(orig,dest)

 for i,side in enumerate(sides):
  if (root/'STOP').exists():raise SystemExit(2)
  paths=[root/k/f'{i:02}.png' for k in [one,two]]
  a,b=[json.loads(q.with_suffix('.json').read_text()) for q in paths]
  if study=='lagoon':
   assert a['lineage']['colorDesign']=='foreshore' and b['lineage']['colorDesign']=='lagoon'
   for g in (a,b):
    assert g['images'][0]['colors']==g['colorPalette']['colors']
    assert g['lineage']['colorDesign']==g['colorPalette']['design']
    for colors in (g['images'][0]['colors'],g['colorPalette']['colors'],g['colorPalette']['lch']):
     assert len(colors)==5
     del colors[1:4]
    del g['lineage']['colorDesign'],g['colorPalette']['design']
   assert a==b
  if study=='inlets':
   assert a['lineage'].pop('mode')=='opposite' and b['lineage'].pop('mode')=='fit'
   t=a['images'][0]['field']['b']['symmetry']
   for key in ['cx','cy']:t[key]*=-1
   assert a==b
  if study=='wakes':
   f=b['images'][0]['field']
   assert f['a']['op']=='growth' and f['a']['channel']=='age'
   t=f['a']['initialContours']['a']
   t['a']={'op':'multiply','a':t['a'],'b':f['b']}
   b['images'][0]['field']=t
   for g in (a,b):
    for k in ['mode','forms','edges']:g['lineage'].pop(k)
   assert a==b
  if study=='veins':
   t=b['images'][0]['field']
   assert t['b']['op']=='reaction'
   t['b']=t['b']['seedField']
   m=b['lineage']
   m['forms'].remove('reaction')
   m['edges'].remove('invert>seedField>reaction')
   m['edges']=[s.replace('reaction>b>mix','invert>b>mix') for s in m['edges']]
   assert m['mode']=='reaction'
   m['mode']='distance'
   assert a==b
  if study=='wakeTones':
   if b['colorPalette']['latents'][11]<.12:assert a==b and paths[0].read_bytes()==paths[1].read_bytes()
   else:
    assert b['lineage']['colorDesign']=='earlyHue'
    for g in (a,b):
     assert g['images'][0]['colors']==g['colorPalette']['colors']
     del g['images'][0]['colors'][1:3]
     del g['colorPalette']['colors'][1:3]
     g['colorPalette'].pop('lch')
     g['colorPalette'].pop('design')
     g['lineage'].pop('colorDesign')
    assert a==b
  if study=='plumes':
   f=b['images'][0]['field']
   assert f['channel']=='value' and f['source']['op']=='traceFlow'
   s=f['source']
   t=a['images'][0]['field']
   assert s['field']==t['b'] and s['flow']['field']==t['a']
   b['images'][0]['field']=t
   for g in (a,b):
    for k in ['mode','forms','edges']:g['lineage'].pop(k)
   assert a==b
  if study in ('carve','light'):
   assert [s['op'] for s in b['pipeline']]==(['relief','soften'] if study=='carve' else ['bloom','glaze'])
   fit=b['lineage']['finish']
   assert a.get('pipeline',[])==[]
   assert b['lineage']['parents']==a['lineage']['parents']+[fit['id']]
   for k in ('forms','edges'):
    assert b['lineage'][k][:len(a['lineage'][k])]==a['lineage'][k]
   for g in [a,b]:
    g.pop('pipeline',None)
    for k in ('finish','parents','forms','edges'):g['lineage'].pop(k,None)
   assert a==b
  if study=='panes':
   mask=b['pipeline'][0].pop('mask')
   assert mask['op']=='threshold' and mask['a']==b['images'][0]['field']
   for g in (a,b):
    for k in ('mode','forms','edges'):g['lineage'].pop(k)
   assert a==b
  if study=='strata':
   field=b['images'][0]['field']
   assert len(b['pipeline'])==1 and not a.get('pipeline')
   s=b['pipeline'][0]
   assert s['op']=='relief' and s['field']==field['a'] and s['mask']==field['a']['a']
   for g in (a,b):
    g.pop('pipeline',None)
    for k in ('mode','forms','edges'):g['lineage'].pop(k)
   assert a==b
  if study=='nested':
   assert a['version']==b['version']==3
   rootNode=b['graph']['nodes'][b['graph']['root']]
   assert rootNode['method']=='shade' and rootNode['reverse']
   assert b['graph']['nodes'][rootNode['a']]['method']=='multiscale'
   assert len(b['graph']['nodes'])==5
   assert b['lineage']['mode']=='pigment'
   rootNode['reverse']=False
   b['lineage']['mode']='geometry'
   assert a==b
  if study=='threads':
   post=a['pipeline'].pop()
   assert post['op']=='transform' and not b['pipeline']
   for g in (a,b):
    _,paint,composite=g['images']
    trace=composite['mask']['source']
    assert trace['op']=='traceFlow' and composite['mask']['channel']=='coverage'
    assert paint['field']==trace['field']==trace['flow']['field']
    for k in ('mode','forms','edges'):g['lineage'].pop(k)
   _,paint,comp=b['images']
   t=paint['field']
   assert t['op']=='transform' and all(post['symmetry'][k]==v for k,v in t['symmetry'].items())
   tr=comp['mask']['source']
   paint['field']=tr['field']=tr['flow']['field']=t['a']
   assert a==b
  if study=='halo':
   for g in (a,b):
    paint,ink,comp=g['images']
    trace=comp['mask']['source']
    assert trace['op']=='traceFlow' and comp['mask']['channel']=='coverage'
    assert trace['field']==trace['flow']['field']
    assert (g is a)==(trace['field']==paint['field'])
    trace.pop('field')
    trace['flow'].pop('field')
    for k in ('mode','forms','edges'):g['lineage'].pop(k)
   for k in ('signals','parents'):
    assert len(b['lineage'][k])==3
    b['lineage'][k].pop()
   assert a==b
  if study=='threadFlow':
   assert b['images'][2]['mask']['source']['flow'].pop('flowBoundary')=='frame'
   assert a==b
  if study=='prisms':
   for g,mode in [(a,'thickness'),(b,'region')]:
    field=g['images'][0]['field']
    if field['op']=='transform':field=field['a']
    assert field['op']=='warp' and field['a']['op']=='shapes'
    assert field['b']['op']=='fracture' and field['b'].pop('channel')==mode
    assert g['lineage'].pop('mode')==mode
   assert a==b
  if study=='aligned':
   for g in (a,b):
    cut=g['images'][0]['field']
    if cut['op']=='transform':cut=cut['a']
    assert cut['op']=='warp' and cut['b']['op']=='fracture'
    assert cut['b']['channel']==('region' if i%2 else 'thickness')
    for key in ('offsetX','offsetY'):
     assert (cut.pop(key)==0)==(g is b)
   assert a==b
  if study=='ore':
   for g,mode in [(a,'plane'),(b,'grain')]:
    paint,ink,comp=g['images']
    t=comp['mask']['source']
    assert t['op']=='contourBands' and comp['mask']['channel']=='coverage'
    assert paint['field']['op']=='mix'
    assert t.pop('field')==(paint['field'] if mode=='grain' else paint['field']['a'])
    assert g['lineage'].pop('mode')==mode
    g['lineage'].pop('edges')
   assert a==b
  if study=='shoals':
   for g,mode in [(a,'carry'),(b,'rebuild')]:
    assert g['lineage'].pop('mode')==mode
    for k in ('forms','edges'):g['lineage'].pop(k)
   t=b['images'][0]['field']['a']['a']
   depth=t['a']
   travel=depth.pop('a')
   assert depth['op']=='distanceTransform' and travel['op']=='advect'
   depth['a']=travel['a']
   travel['a']=depth
   t['a']=travel
   assert a==b
  if study=='profiles':
   for g,mode in [(a,'profile'),(b,'rebuild')]:
    assert g['lineage'].pop('mode')==mode
    for k in ('forms','edges'):g['lineage'].pop(k)
   inv=b['images'][0]['field']['a']
   cut=inv['a']
   depth=cut['a']
   travel=depth.pop('a')
   assert depth['op']=='distanceTransform' and travel['op']=='advect'
   depth['a']=travel['a']
   travel['a']=cut
   inv['a']=travel
   assert a==b
  if study=='lace':
   edge=b['images'][0]['field']['a']['a']['a']
   assert edge['op']=='distanceTransform' and edge['a']['op']=='deform'
   edge['a']=edge['a']['a']
   for g in (a,b):
    for k in ('forms','edges','mode'):g['lineage'].pop(k)
   assert a==b
  if study=='positions':
   assert a['lineage']['experiment']==['strata','routing'][i%2]
   assert b['lineage']['experiment']==['ore','shoal'][i%2]
   assert b['lineage']['mode']==['plane','profile'][i%2]
   if i%2:assert a['lineage']['mode']=='wallpaper'
  if study=='feathers':
   t=a['images'][2]['mask']
   assert t['op']=='transform'
   a['images'][2]['mask']=t['a']
   for g,mode in [(a,'strokes'),(b,'field')]:
    n=g['images'][2]['mask']['source']
    assert n['field']==n['flow']['field'] and n['flow']['flowBoundary']=='frame'
    if mode=='field':
     assert n['field']['symmetry']==t['symmetry']
     n['field']=n['flow']['field']=n['field']['a']
    assert g['lineage'].pop('mode')==mode
    for k in ('forms','edges'):del g['lineage'][k]
   assert a==b
  if study=='hueAlone':
   if a['colorPalette'].get('design')!='mineral':assert a==b
   else:
    assert b['lineage'].pop('hueShift')==json.loads((root/'dyeFit'/f'{i:02}.json').read_text())['lineage']['dye']
    assert b['lineage']['colorDesign']=='hueShift'
    for old,new in zip(a['colorPalette']['lch'],b['colorPalette']['lch']):
     assert max(abs(x-y) for x,y in zip(old[:2],new[:2]))<.0035
    for g in (a,b):
     assert g['images'][0].pop('colors')==g['colorPalette'].pop('colors')
     del g['lineage']['colorDesign']
     for key in ('design','ground','groundLch','lch'):del g['colorPalette'][key]
    assert a==b
  if study=='fronds':
   for g,mode in [(a,'free'),(b,'lean')]:
    n=g['images'][2]['mask']['a']['source']
    assert n['flow']['flowBoundary']=='frame'
    assert n['flow'].pop('field')==(n['field'] if mode=='free' else g['images'][1]['field'])
    assert g['lineage'].pop('mode')==mode
    del g['lineage']['edges']
   assert a==b
  if study=='sheets':
   t=b['images'][2]['mask']
   assert t['op']=='deform' and t['type']=='pinch' and t['reverse'] and t['boundary']=='clamp'
   b['images'][2]['mask']=t['a']
   if a['lineage']['style']=='rotate':
    assert t['a']['symmetry']['mode']=='dihedral'
    t['a']['symmetry']['mode']='rotate'
   for g,m in [(a,'strokes'),(b,'inside')]:
    assert g['lineage'].pop('mode')==m
    for k in ('forms','edges','style'):del g['lineage'][k]
   assert a==b
  if study=='tideline':
   assert a['lineage']['parents']==b['lineage']['parents'][:2]
   def sources(n):
    if not isinstance(n,dict):return []
    if n.get('op')=='growth':return [n]
    return [s for t in n.values() for s in sources(t)]
   for g in (a,b):
    for img in g['images']:
     for n in sources(img):
      src=n.pop('initialContours')
      assert src['op']=='isocontour'
      assert src['a']['op']==('shapes' if g is a else b['lineage']['type'])
    for k in ('forms','edges','experiment','parents','signals','type'):del g['lineage'][k]
   assert a==b
  if study=='turns':
   t=b['images'][2]['mask']
   assert t['op']=='deform' and t['type']=='twist' and t['reverse'] and t['boundary']=='mirror'
   assert t['falloff']==0 and t['a']['symmetry']['angle']==0
   t['a']['symmetry']['angle']=t['amount']*8
   b['images'][2]['mask']=t['a']
   for g in (a,b):
    for k in ['mode','forms','edges']:g['lineage'].pop(k)
   assert a==b
  if study=='shale':
   x,y=[g['images'][2]['mask']['a'] for g in (a,b)]
   assert y['a']['op']=='add' and y['a']['b']['op']=='linearRemap'
   assert y['a']['b']['a']==next(i for i in b['images'] if i.get('treatment')=='relief')['field']
   y['a']=y['a']['a']
   y['amount']=x['amount']
   for g in (a,b):
    for k in ['mode','forms','edges']:g['lineage'].pop(k)
   assert a==b
  if study=='folds':
   assert b['images'][2]['mask']['symmetry'].pop('scalarBoundary')=='mirror'
   assert b['lineage']['mode']=='direct'
   b['lineage']['mode']='strokes'
   assert a==b
  if study=='beds':
   x=b['images'][0]['field']
   assert x['op']=='mix' and x['b']==b['images'][1]['field']['a'] and x['b']['op']=='terrace'
   b['images'][0]['field']=x['a']
   for g in (a,b):
    for k in ['mode','forms','edges']:g['lineage'].pop(k)
   assert a==b
  if study=='slopes':
   x,y=[g['images'][2]['mask']['a'] for g in (a,b)]
   z=y['a']['a']
   assert z['op']=='multiply' and z['a']==z['b']==x['a']['a']
   y['a']['a']=z['a']
   assert y['a']['b']['outputMax']==x['a']['b']['outputMax']*.106
   y['a']['b']['outputMax']=x['a']['b']['outputMax']
   assert y['sharpness']==x['sharpness']/.106
   y['amount']=x['amount']
   y['sharpness']=x['sharpness']
   for g in (a,b):
    for k in ['mode','forms','edges']:g['lineage'].pop(k)
   assert a==b
  if study=='embers':
   f,g=[t['images'][2]['mask']['source'] for t in (a,b)]
   assert f['field']==dict(op='constant',value=a['lineage']['target'])
   gate=g['field']
   assert gate['op']=='threshold'
   src=gate['a']['a'] if b['colorPalette']['pale'] else gate['a']
   assert src['channel']=='luminance' and src['artwork']['images']==[b['images'][0]]
   g['field']=f['field']
   for z in (a,b):
    for k in ['mode','forms','edges']:z['lineage'].pop(k)
   assert a==b
  if study=='tension':
   assert a['lineage']['parents']==b['lineage']['parents'] and a['colorPalette']==b['colorPalette']
   assert a['images'][0]==b['images'][0]
   assert a['images'][1]['field']['initialContours']==b['images'][1]['field']['initialContours']
  if study=='taut':
   assert a['lineage']['parents']==b['lineage']['parents'] and a['colorPalette']==b['colorPalette']
   assert a['images'][0]==b['images'][0]
   assert a['images'][1]['field']==dict(b['images'][2]['mask'],channel='age')
   assert a['images'][1]['field']['initialContours']==b['images'][1]['field']['a']['a']
  if study=='paper':
   assert a['lineage']['parents']==b['lineage']['parents'] and a['colorPalette']==b['colorPalette']
   assert a['images'][1:]==b['images'][1:] and a['images'][0]['field']==b['images'][0]['field']['a']['a']
   assert b['images'][0]['field']['b']['a']['source']['flow']==a['images'][1]['field']['flow']
  if study=='dies':
   for f in [b['images'][1]['field'],b['images'][2]['mask']['b']]:
    assert f['a']['op']=='deform'
    f['a']=f['a']['a']
   for t in [a,b]:
    for k in ['mode','forms','edges']:t['lineage'].pop(k)
   assert a==b
  if study=='enamel':
   assert a['lineage']['parents']==b['lineage']['parents'] and a['colorPalette']['latents']==b['colorPalette']['latents']
   assert a['images'][1:]==b['images'][1:]
   assert a['images'][0]['field']==b['images'][0]['field']['a']['a']
   assert b['images'][0]['field']['a']['b']['a']['a']==b['images'][1]['field']['a']
  if study=='dye':
   if a['colorPalette'].get('design')!='mineral':assert a==b
   else:
    assert b['lineage'].pop('dye')['i'] in range(1,5)
    assert b['lineage']['colorDesign']=='dye'
    for g in (a,b):
     assert g['images'][0].pop('colors')==g['colorPalette'].pop('colors')
     del g['lineage']['colorDesign']
     for key in ('design','ground','groundLch','lch'):del g['colorPalette'][key]
    assert a==b
  if study=='eclipse':
   for g,mode in [(a,'gradient'),(b,'curl')]:
    t=g['images'][2]['mask']['source']
    assert t['op']=='traceFlow' and t['flow']['flowBoundary']=='frame'
    assert t['field']['a']['a']==t['flow']['field']
    assert t['flow'].pop('op')==g['lineage'].pop('mode')==mode
    for k in ('forms','edges'):del g['lineage'][k]
   assert a==b
  if study=='cinders':
   for g,k in [(a,'edge'),(b,'density')]:
    t=g['images'][0]['field']
    if t['op']=='transform':t=t['a']
    assert t['op']=='multiply' and t['a']['op']=='artworkChannel'
    assert t['a'].pop('channel')==g['lineage'].pop('mode')==k
   assert a==b
  if study=='apertures':
   assert a['lineage']['parents']==b['lineage']['parents'] and a['colorPalette']==b['colorPalette']
   for g,name in [(a,'fold'),(b,'transform')]:
    t=g['images'][2]['mask']['source']
    assert t['flow']['op']=='curl' and t['flow']['flowBoundary']=='frame'
    assert t['field']['a']['a']==t['flow']['field']
    assert t['flow']['field']['b']['a']['op']==name
   assert a['images'][2]['mask']['source']['steps']==b['images'][2]['mask']['source']['steps']
  if study=='wall':
   if 'wallFit' in b['lineage']:
    fit=b['lineage'].pop('wallFit')
    t=b['images'][0]['field']['symmetry']
    assert t['group']==fit['to'] and fit['from']!=fit['to']
    t['group']=fit['from']
    with Image.open(paths[0]) as im:assert max(u-l for l,u in im.convert('RGB').getextrema())==0
    with Image.open(paths[1]) as im:assert max(u-l for l,u in im.convert('RGB').getextrema())>0
   else:assert paths[0].read_bytes()==paths[1].read_bytes()
   assert a==b
  if study=='flare':
   assert 'current' in a['lineage']
   assert b['lineage']['experiment']==('tension' if i%2 else 'embers')
  if study=='fault':
   assert a['lineage']['experiment']=='routing' and b['lineage']['experiment']=='shale'
   assert a['lineage']['mode']==('hyperbolic' if i%2 else 'dihedral')
   assert b['lineage']['mode'] in ('squared','extended')
  if study=='bead':
   assert a['lineage']['experiment']=='routing'
   assert a['lineage']['mode']==('shade' if i%2 else 'logPolar')
   assert b['lineage']['experiment'] in (['frond','estuary'] if i%2 else ['plumage'])
  if study=='places':
   assert a['lineage']['experiment']=='routing'
   assert a['lineage']['mode']==('logPolar' if i%2 else 'wallpaper' if (i//2)%2 else 'multiscale')
   assert b['lineage']['experiment']==['openArc','cinder'][i%2]
   assert b['lineage']['mode']==['curl','edge'][i%2]
  if study=='sweeps':
   base=a['images'][0]['field'].pop('b')
   sweep=b['images'][0]['field'].pop('b')
   assert sweep['op']=='growth' and sweep['initialContours']['a']==base['a']['a']
   for key in ['mode','forms','edges']:
    for g in (a,b):g['lineage'].pop(key)
   assert a==b
  if study=='basins':
   t=b['images'][0]['field']['b']
   assert t['a']['source']['op']=='contourBands'
   t['a']=t['a']['source']['field']
   assert t['a']['op']=='threshold'
   t['a']['sharpness']=4.1/t['a']['amount']
   b['lineage']['forms'].remove('contourBands')
   b['lineage']['edges'].remove('threshold>field>contourBands')
   b['lineage']['edges']=[x.replace('contourBands>a>invert','threshold>a>invert') for x in b['lineage']['edges']]
   assert a['lineage'].pop('mode')=='body' and b['lineage'].pop('mode')=='echo'
   assert a==b
  if study=='crossings':
   assert b['images'][0]['field']['a']['op']=='terrace'
   b['images'][0]['field']['a']=b['images'][0]['field']['a']['a']
   b['lineage']['forms'].remove('terrace')
   b['lineage']['edges'].remove('threshold>a>terrace')
   b['lineage']['edges']=[x.replace('terrace>a>mix','threshold>a>mix') for x in b['lineage']['edges']]
   assert a['lineage'].pop('mode')=='flowing' and b['lineage'].pop('mode')=='stepped'
   assert a==b
  if study=='reactionTime':
   fit=b['lineage'].pop('timeFit',None)
   if fit:
    t=b['images'][0]['field']
    if t['op']=='normalize':t=t['a']
    if t['op']=='patternChannel':
     assert t['channel']=='value'
     t=t['source']['field']
    while t['op']!='reaction':t=t['a']
    assert t['iterations']==fit['to']<fit['from']
    t['iterations']=fit['from']
   else:assert paths[0].read_bytes()==paths[1].read_bytes()
   assert a==b
  if study=='pockets':
   for graph,mode,op in [(a,'bodies','invert'),(b,'shells','ridge')]:
    m=graph['lineage']
    assert m.pop('mode')==mode
    t=graph['images'][0]['field']['b']
    assert t['op']==op and t['a']['a']['a']['orbitGrid']==900
    t['op']='invert'
    m['forms']=['invert' if x==op else x for x in m['forms']]
    m['edges']=[x.replace('>'+op,'>invert').replace(op+'>','invert>') for x in m['edges']]
   assert a==b
  if study=='axis':
   def trim(node):
    if isinstance(node,dict):
     if node.get('mode')=='joukowski':
      for k in ['boundary','direction','radius','angle','cx','cy']:node.pop(k,None)
     for child in node.values():trim(child)
   trim(a['images'][0]['field'])
   trim(b['images'][0]['field'])
   assert a==b
  if study=='paintSpan':
   fit=b['lineage'].pop('paintFit',None)
   if fit:
    p=b['images'][0]
    if fit['type']=='opacity':
     assert p['alpha']==1
     p['alpha']=fit['alpha']
    else:
     assert p['field']['op']=='linearRemap'
     p['field']=p['field']['a']
     b['lineage']['forms'].remove('linearRemap')
     b['lineage']['edges']=a['lineage']['edges']
   assert a==b
  if study=='fiberFrame':
   layer=b['images'][0]['field']
   assert layer['b'].pop('guideBoundary')=='clamp'
   if b['lineage'].pop('reflected'):
    def unfold(node):
     if not isinstance(node,dict):return
     if node.get('op')=='symmetry' and node['symmetry']['mode']=='joukowski':
      assert node['a']['symmetry']==dict(mode='mirrorY',angle=0)
      node['a']=node['a']['a']
      return
     for child in node.values():unfold(child)
    unfold(layer)
    b['lineage']['forms'].remove('transform/mirrorY/scalar')
    b['lineage']['edges']=a['lineage']['edges']
   assert a==b
  if study=='fibers':
   f=a['images'][0]['field']
   assert f['op']=='mix' and f.pop('amount')==.56
   f['op']='multiply'
   for k in ['forms','edges','mode']:
    a['lineage'].pop(k)
    b['lineage'].pop(k)
   assert a==b
  if study=='ground':
   old=b['lineage'].pop('ground')
   assert a['colorPalette']['latents']==b['colorPalette']['latents']
   assert old['colors']==a['images'][0]['colors']
   b['images'][0]['field']['amount']=old['amount']
   b['images'][0]['colors']=old['colors']
   b['lineage']['colorDesign']=a['lineage']['colorDesign']
   b['colorPalette']=a['colorPalette']
   assert a==b
  if study=='weight':
   x=b['images'][0]['field']
   assert x['b']['op']=='invert' and x['b']['a']['op']=='threshold' and x['b']['a']['a']['op']=='distanceTransform'
   x['b']=x['b']['a']['a']['a']
   for k in ['forms','edges','weight']:b['lineage'].pop(k)
   for k in ['forms','edges']:a['lineage'].pop(k)
   assert a==b
  if study=='detail':
   f=b['images'][0]['field']['b']
   assert f['op']=='flame' and f.pop('orbitGrid')==900
   assert a==b
  if study=='orbit':
   f,g=[h['images'][0]['field']['b'] for h in (a,b)]
   assert f['op']==g['op']=='flame'
   assert a['lineage']['mode']=='join' and b['lineage']['mode']=='turn'
   assert [x['scale'] for x in f['transforms']]==[x['scale'] for x in g['transforms']]
   f['transforms']=g['transforms']
   a['lineage']['mode']='turn'
   assert a==b
  if study=='phase':
   field=a['images'][0]['field']['b']
   field['iterations']*=2
   field['historyInterval']=1
   for key in ['flowInfluence','repulsionStrength','springStrength']:field[key]/=2
   a['lineage']['mode']='finer'
   assert a==b
  if study=='currents':
   field=a['images'][0]['field']['b']
   assert field['flowInfluence']==0 and b['images'][0]['field']['b']['flowInfluence']>0
   field['flowInfluence']=b['images'][0]['field']['b']['flowInfluence']
   a['lineage']['mode']='moving'
   assert a==b
  if study=='tides':
   assert a['images'][0]['field']['b']['channel']=='age'
   assert b['images'][0]['field']['b']['channel']=='density'
   a['images'][0]['field']['b']['channel']=a['lineage']['channel']='density'
   assert a==b
  if study=='distance':
   fit=b['lineage'].get('distanceFit')
   def restore(n):
    if not isinstance(n,dict):return
    if n.get('op')=='distanceTransform':
     assert n['threshold']==fit['to']
     n['threshold']=fit['from']
     return
    restore(n.get('a'))
    restore(n.get('b'))
   if fit:
    b['lineage'].pop('distanceFit')
    restore(b['images'][0]['field'])
   assert a==b
  if study=='levels':
   fit=b['lineage'].get('levelFit')
   assert a['colorPalette']==b['colorPalette']
  if study=='spacing':
   trial=b['images'][0]['field']['a']['source']
   fit=b['lineage'].pop('contourFit')
   trial['lineFrequency'],trial['lineWidth']=fit['from']
   assert a==b
  for k in 'AB':
   q=paths[int(side!=k)]
   with Image.open(q) as im:
    assert im.size==(900,900)
    im.verify()
   dest=panel/f'{i:02}-{k}.png'
   if not dest.exists():os.link(q,dest)
   assert os.path.samefile(q,dest)
  rows.append(dict(first=side,**{k:a['lineage'].get(k) for k in ['mode','material','deform','paths','parents']}))
  if study in controls:
   rows[-1].update(ref=refs[i],fit=fit,material=a['images'][0]['treatment'])
 for start in range(0,64,16):
  dest=panel/f'{start:02}.jpg'
  if dest.exists():continue
  if (root/'STOP').exists():raise SystemExit(2)
  files=[str(panel/f'{i:02}-{k}.png') for i in range(start,start+16) for k in 'AB']
  tmp=dest.with_suffix('.part.jpg')
  subprocess.run(['montage',*files,'-tile','8x4','-geometry','192x192+2+2','-background','#191918',str(tmp)],check=True)
  tmp.replace(dest)
 temp=out/'pairs.tmp'
 temp.write_text(json.dumps(rows))
 temp.replace(out/'pairs.json')
 stats(one)
 stats(two)
if __name__=='__main__':prepare(*sys.argv[1:4],int(sys.argv[4]))
