"""Search whole source-family rewrites. No per-image routing at inference."""

import sys
from itertools import product
import json

import numpy as np
from aesthetics import evaluate, REFERENCE
from prior_objective import FLOOR, WEIGHTS
from style_report import study, config, bank, jumps, metrics
from quality import make
from style_metrics import ops

# Keep the family groups fixed across both seed blocks.
GROUPS = [
    ('drift',fields,[0,635,636,637,638,639])
    for fields in [['waves'],['radial'],['ridged','gabor','physarum']]
] + [
    ('periodic',[f],[0,*range(615,620),*range(625,630)])
    for f in ['waves','radial','gyroid','shapes']
] + [('partition',[f],[0,*range(645,650)]) for f in ['cells','terrain']]

if '--pigment' in sys.argv:
    GROUPS = [
        ('periodic',[f],[0,625,626,627,628,629,*range(661,666)])
        for f in ['waves','radial','gyroid','shapes']
    ] + [('airAndInk',[f],[0,*range(671,676)]) for f in ['cells','terrain']] + [
        ('loadedBrush',['gabor','ridged','reaction','physarum','deposition','flame'],[0,*range(681,686)])
    ]

BRUSH = '--brush' in sys.argv
PAPER = '--paper' in sys.argv
STRUCTURE = '--structure' in sys.argv
INK = '--ink' in sys.argv or PAPER or STRUCTURE
BASE = 731 if INK else 691 if BRUSH else 603
if BRUSH:
    GROUPS = [
        ('brushPlane',[f],[0,*range(699,704)]) for f in ['waves','radial','cells']
    ] + [('vaporStudy',['terrain'],[0,*range(709,714)])]

if INK:
    GROUPS = [
        ('wetEdge',[f],[0,*range(733,738)]) for f in ['waves','radial','cells']
    ] + [
        ('linePlate',fs,[0,*range(743,748)])
        for fs in [['waves','gyroid','radial','shapes'],['terrain','cells'],['branches','reaction','gabor','ridged','flame','physarum','deposition','fluid','growth','fracture','julia','tiles']]
    ]

if PAPER:
    GROUPS[:3]=[('paperTooth',fields,[0,*range(753,758)]) for fields in
                [['waves'],['radial'],['gabor','ridged','physarum']]]

if STRUCTURE:
    # Independent designs for each source slot. Exclude the serrated and
    # overly repetitive candidates identified in the contact sheets.
    GROUPS=[('structure',[f],[0,772,781,785,801,805])
            for f in ['waves','radial','cells']] + [
        ('blockwork',fs,[0,811,812,813,815] if '--no-glow' in sys.argv else [0,*range(811,816)])
        for fs in [['waves','radial'],['cells','terrain'],['gyroid']]
    ]

    if '--light' in sys.argv:
        GROUPS[4]=('luminousInk',['cells','terrain'],[0,*range(825,830)])

def patches(route,offset):
    for (key,fields,_),i in zip(GROUPS,route,strict=True):
        if not i:continue
        if key=='structure':
            key='scaffold' if i<781 else 'cartography' if i<791 else 'networkPrint'
        if key=='periodic' and i>=661:key='printGround'
        if key=='periodic':key='compositionStudy' if i<625 else 'currentPrint'
        if i>=825:key='luminousInk'
        yield i+5*offset,fields,key

def save(first,route,title,styles=(None,None)):
    for offset in [0,1]:
        base=BASE+offset
        tune=config(base)['tune'].copy()
        subsets=[]
        for source,fields,key in patches(route,offset):
            name='motif-'+key
            value=config(source)['tune'][name]
            tune.setdefault(name,{}).update(dict.fromkeys(fields,value))
            subsets.append([source,fields])
        rules=config(base).get('motifRules',{}).copy()
        for name,style in zip(('motif-networkPrint',) if STRUCTURE else ('motif-paperTooth' if PAPER else 'motif-wetEdge','motif-linePlate') if INK else ('motif-brushPlane','motif-vaporStudy'),styles):
            if style and name in tune:
                rules[name]=dict(styles=[style],rate=1)
        make(first+offset,base,title+(' · replication' if offset else ''),
             detailBase=base,subsets=subsets,tune=tune,motifRules=rules)

def screen(offset, candidates=None, styles=(None,None)):
    base=BASE+offset
    reference=study(base)
    long=metrics(study(226+offset))
    original=metrics(reference)
    style=evaluate(reference)
    banks={0:{}}
    for _,_,options in GROUPS:
        for i in options[1:]:
            if i not in banks:
                banks[i]=bank(i+5*offset)
    pool=reference.copy()
    substitutions={}
    for j,(_,fields,options) in enumerate(GROUPS):
        for i in options:
            change=[]
            for index,r in enumerate(reference):
                if BRUSH or INK:
                    style_gate=styles[int(j>=3)]
                    if style_gate and (not STRUCTURE or 801<=i<=805) and (r['choices'].get('marks') or r['choices']['appearance'])!=style_gate:continue
                if r['choices']['field'] in fields and r['seed'] in banks[i]:
                    change.append((index,len(pool)))
                    pool.append(banks[i][r['seed']])
            substitutions[j,i]=change
    w=evaluate(pool)
    score=np.array([r['artclip'] for r in pool])
    nodes=np.array([r['nodes'] for r in pool])
    results={}
    emb=np.array([r['e'] for r in pool])
    near=(1-emb@emb.T)<FLOOR*max(original['image'],long['image'])
    np.fill_diagonal(near,False)
    fixed=set(range(len(reference)))
    coverage={}
    members={}
    for j,(_,_,options) in enumerate(GROUPS):
        slots={k for i in options for k,_ in substitutions[j,i]}
        assert slots<=fixed
        fixed-=slots
        for i in options:
            changes=dict(substitutions[j,i])
            members[j,i]=[changes.get(k,k) for k in slots]
            coverage[j,i]=near[:,members[j,i]].any(1)
    always=near[:,list(fixed)].any(1)
    if INK:
        # All draws are partitioned into disjoint groups. The nearest neighbor
        # of each row is the closest of its per-group nearest neighbors.
        keys=sorted(set().union(*(r['g'] for r in pool)))
        counts=np.array([[r['g'].get(k,0) for k in keys] for r in pool],float)
        graph=np.sqrt(counts/counts.sum(1,keepdims=True))
        colors=np.sqrt([r['h'] for r in pool])
        pairs=np.sqrt(np.maximum(0,1-colors@colors.T))
        usage=np.array([['node:'+k in r['g'] for k in ops] for r in pool],float)
        def nearest(vectors,root):
            d=np.maximum(0,1-vectors@vectors.T)
            if root:d=np.sqrt(d)
            np.fill_diagonal(d,np.inf)
            return {key:d[:,group].min(1,initial=np.inf) for key,group in members.items()}
        members[-1,0]=list(fixed)
        distances=[nearest(emb,False),nearest(graph,True)]
        np.fill_diagonal(pairs,0)
        sums={(k,t):pairs[np.ix_(a,b)].sum() for k,a in members.items() for t,b in members.items()}
        checked=False
        def quick(route,idx):
            groups=[(-1,0),*enumerate(route)]
            image,structure=[np.median(np.minimum.reduce([d[g] for g in groups])[idx]) for d in distances]
            freq=usage[idx].sum(0)
            # Style labels are inherited from each parent.
            return dict(styles=original['styles'],image=image,graph=structure,
                        color=sum(sums[g,h] for g in groups for h in groups)/(len(idx)*(len(idx)-1)),
                        ops=freq.sum()**2/(freq@freq))
    rng=np.random.default_rng(604)
    routes=np.stack([rng.choice(opts+[0]*5,60000) for _,_,opts in GROUPS],axis=1)
    if candidates is None:
        candidates=product(*(g[2] for g in GROUPS)) if BRUSH or INK else set(map(tuple,routes.tolist()))
    # Precompute additive score differences before doing nearest-neighbor work.
    delta={key:sum(score[v]-score[k] for k,v in swaps) for key,swaps in substitutions.items()}
    for route in sorted(candidates):
        if INK and sum(delta[j,i] for j,i in enumerate(route)) < -.06*len(reference):continue
        if PAPER and not any(route[:3]):continue
        if '--pigment' in sys.argv and max(route)<661:continue
        idx=np.arange(len(reference))
        for j,i in enumerate(route):
            for k,v in substitutions[j,i]:
                assert idx[k]==k
                idx[k]=v
        close=always.copy()
        for j,i in enumerate(route):close|=coverage[j,i]
        if close[idx].sum()>len(idx)//2:continue
        raw=score[idx].mean()
        if raw<original['score']-.2:continue
        z=w['adjusted'][idx]
        weights=w['membership'][idx]
        share=weights.mean(0)
        leaders=weights[np.argsort(-z,kind='stable')[:len(idx)//5]].mean(0)
        if INK:
            if raw<original['score']-.06 or share[0]>style['share'][0]+.003:continue
            if '--graphic' in sys.argv and (share[3]<=style['share'][3] or share[2]<style['share'][2]-.003):continue
            if STRUCTURE:
                if share[0]>=style['share'][0] or share[2]+share[3]<=style['share'][2]+style['share'][3]:continue
            elif share[1]+share[3]<=style['share'][1]+style['share'][3]:continue
        elif BRUSH:
            if share[0]>=style['share'][0] or leaders[0]>style['leaders'][0]+.01:continue
            if share[1]<=style['share'][1] or leaders[1]<=style['leaders'][1]:continue
        elif share[0]>=style['share'][0]-.02 or leaders[0]>style['leaders'][0]+.01:continue
        if '--pigment' in sys.argv and min(share[1:]-style['share'][1:])<-.002:continue
        m=quick(route,idx) if INK else metrics([pool[k] for k in idx])
        if INK and not checked:
            checked=True
            exact=metrics([pool[k] for k in idx])
            for key in WEIGHTS:assert np.isclose(m[key],exact[key]),key
        retention={k:m[k]/original[k] for k in WEIGHTS}
        if min(min(retention.values()),min(m[k]/long[k] for k in WEIGHTS))<FLOOR:continue
        def entropy(v):return -v@np.log(v)/np.log(len(v))
        balance=(entropy(share)+entropy(leaders))/2
        size=129+jumps(base)
        extra=len({k for _,_,k in patches(route,offset)})
        gain=(z.mean()-style['adjusted'].mean())*SCALE+3*(balance-style['balance'])
        gain+=sum(v*(retention[k]-1) for k,v in WEIGHTS.items())
        gain-=2*max(0,np.log2(nodes[idx].mean()/original['nodes']))+np.log2((size+extra)/size)
        if gain>0:results[route]=(gain,raw,share[0],leaders[0],*share[1:],leaders[1])
    return results

SCALE=json.loads(REFERENCE.read_text())['scale']
if __name__=='__main__' and '--save' not in sys.argv:
    if (BRUSH or INK) and '--styles' in sys.argv:
        winners={}
        for styles in product([None,'texture','relief'],[None] if INK else [None,'texture','relief']):
            b=screen(1,styles=styles)
            a=screen(0,b,styles)
            for route in a.keys()&b.keys():
                use_gate=any(801<=i<=805 for i in route) if STRUCTURE else any(route[:3])
                key=(route,styles[0] if use_gate else None,styles[1] if any(route[3:]) else None)
                winners[key]=(a[route],b[route])
        print(len(winners))
        for key,(x,y) in sorted(winners.items(),key=lambda e:sum(t[0] for t in e[1]),reverse=True)[:16]:
            print(key,*(np.round(t,3).tolist() for t in [x,y]))
        sys.exit()
    b=screen(1)
    a=screen(0,b)
    both=a.keys()&b.keys()
    print(len(a),len(b),len(both))
    for route in sorted(both,key=lambda r:a[r][0]+b[r][0],reverse=True)[:12]:
        print(route,np.round(a[route],3),np.round(b[route],3))

if __name__=='__main__' and '--save' in sys.argv and '--pigment' not in sys.argv and not BRUSH and not INK:
    save(655,(0,0,0,627,0,617,0,0,0),'Veiled waves and inlaid gyroids')
    save(657,(0,0,0,627,0,625,0,0,0),'Veiled waves and diffuse gyroids')
    save(659,(635,0,0,627,0,628,0,0,0),'Cloud prints, veiled waves and cut gyroids')
if __name__=='__main__' and '--save' in sys.argv and '--pigment' in sys.argv:
    save(691,(0,0,627,626,0,671,683),'Translucent terrain and bristle ribbons')
    save(693,(627,0,625,663,0,671,682),'Dragged washes and layered terrain')
    save(695,(0,0,627,625,0,671,683),'Diffuse shapes with bristle ribbons')
    save(697,(0,665,628,626,0,671,683),'Radial mist, cutouts and bristle ribbons')
if __name__=='__main__' and '--save' in sys.argv and BRUSH:
    save(719,(0,700,0,0),'Chalk on radial sources')
    save(721,(700,701,0,709),'Chalk, long strokes and cropped light',('texture','relief'))
    save(723,(0,0,700,713),'Chalked cells and paper edges',('texture','texture'))
    save(725,(0,702,0,0),'Four-tone radial ground')
    save(727,(702,700,0,709),'Painted waves, radial chalk and cropped light',('texture','texture'))
    save(729,(700,702,0,709),'Chalk waves and stepped radial paintings',('relief','texture'))
    # Remove both brushPlane routes from 727/728, preserving the texture gate.
    save(731,(0,0,0,709),'Cropped light only', (None,'texture'))
if __name__=='__main__' and '--save' in sys.argv and INK and not PAPER and not STRUCTURE:
    save(763,(736,733,0,743,0,744),'Resist, washes and printed grounds',('texture',None))
    save(765,(736,733,0,0,0,744),'Resist and selective washes',('texture',None))
if __name__=='__main__' and '--save' in sys.argv and PAPER:
    save(767,(755,0,756,744,0,744),'Broken edges and shaded inks')
if __name__=='__main__' and '--save' in sys.argv and INK and not PAPER and not STRUCTURE:
    save(769,(736,0,0,0,0,743),'Outlined waves and stepped grounds',('relief',None))
if __name__=='__main__' and '--save' in sys.argv and STRUCTURE:
    save(821,(0,772,0,811,814,0),'Tile streets and luminous branches')
    save(823,(0,801,0,811,814,0),'Mixed networks and luminous branches',('relief',None))
    save(835,(772,801,0,0,812,0),'Branches and tile streets without glow',('relief',None))
    save(837,(0,801,0,814,826,0),'Light-directed branches',('relief',None))
    save(839,(0,801,0,811,827,0),'Open light and tile streets',('relief',None))
    save(841,(0,801,0,811,826,0),'Tile streets and light-directed branches',('relief',None))
