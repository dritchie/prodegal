// Work backwards from a spatial brief. The search is over fields before paint.
// The grid represents block averages of 900px fields, not rendered proposals.
import fs from 'node:fs'
import {compile} from '../typed-grammar/language/compile.mjs'
import {rng} from '../../dist/engine.js'
import {casement} from './casement.mjs'
import {sorrel} from './sorrel.mjs'
import {oxbow} from './oxbow.mjs'
import {penumbra} from './penumbra.mjs'
import {damask} from './damask.mjs'
import {radii} from './radii.mjs'
import {parterre} from './parterre.mjs'
import {coast,selvedge} from './soundings.mjs'
import {islets} from './islets.mjs'
import {flint} from './flint.mjs'
import {samplePalette} from '../../dist/continuous-palette.js'
import {assertDistinctBlends} from '../../dist/guided-blends.js'
import {audit} from './forest.mjs'
import {pairs} from './signal-study.mjs'
import {canPlace} from './quiet-lines.mjs'
import {counterchange} from './counterchange.mjs'
import {cast} from './casts.mjs'
import {edgeChange} from './edge-study.mjs'
import {tiling} from './tiling.mjs'
import {tide} from './tides.mjs'
import {finer} from './phase-test.mjs'
import {orbitDrawing} from './orbit-plan.mjs'
import {fiberDrawing} from './fiber-cut.mjs'
import {inlet} from './inlets.mjs'
import {wake} from './inlet-wake.mjs'
import {vein} from './veins.mjs'
import {plume} from './plumes.mjs'
import {panes} from './panes.mjs'
import {strata} from './strata.mjs'
import {threads} from './threads.mjs'
import {eclipse} from './eclipse.mjs'
import {embers} from './embers.mjs'
import {slate} from './slate.mjs'
import {nacre} from './nacre.mjs'
import {tug} from './tug.mjs'
import {lantern} from './lantern.mjs'
import {garden} from './garden.mjs'
import {continent} from './continent.mjs'
import {shorterRest} from './whorl-spacing.mjs'
import {whorl,periodicSource} from './whorl.mjs'
import {spool} from './spool.mjs'
import {leading} from './leading.mjs'
import {foreshore} from './foreshore.mjs'
import {plumes,grazingLight} from './murmuration.mjs'
import {lodestar} from './lodestar.mjs'
import {silk} from './trail-weave.mjs'
import {tidal} from './tidal-lines.mjs'
import {tension} from './tension.mjs'
import {centralFold} from './sedge.mjs'
import {millet} from './millet.mjs'
import {colorZones} from './pigment-trails.mjs'
import {shale} from './shale.mjs'
import {plumage} from './plumage.mjs'
import {frond} from './frond.mjs'
import {cinder} from './cinders.mjs'
import {ore} from './ore.mjs'
import {shoal} from './shoals.mjs'
import {halo} from './halo.mjs'
import {frameThreads} from './thread-frame.mjs'
import {crossing} from './crossings.mjs'
import {basin} from './basins.mjs'
import {sweep} from './basin-sweep.mjs'
import {currentPath} from './current-paths.mjs'
import {bough} from './boughs.mjs'
import {facet} from './facet-study.mjs'
const load=k=>JSON.parse(fs.readFileSync('../../dist/atelier/runs/references/'+k+'.json'))
const signals=load('signals'), bank=load('forest')
const broad=load('layouts').map(({id,j,layout})=>({...signals.find(s=>s.id===id&&s.j===j),layout}))
const fine=signals.filter(p=>p.broad<.4&&p.sd>.09)
const W=60,N=W*W
const shuffle=(a,r)=>{
 for(let i=a.length-1;i>0;i--){const j=Math.floor(r()*(i+1));[a[i],a[j]]=[a[j],a[i]]}
 return a
}
// Four-neighbour components. Ignore crumbs for the count but charge for
// them when assessing how much of the field is explained by the groups.
export function groups(data,level){
 const on=Uint8Array.from(data,x=>x>level),queue=new Uint16Array(N),parts=[]
 let area=0
 for(let i=0;i<N;i++){
  if(!on[i])continue
  let count=1,x=0,y=0,rim=0
  queue[0]=i;on[i]=0
  const add=j=>{if(on[j]){on[j]=0;queue[count++]=j}}
  for(let k=0;k<count;k++){
   const j=queue[k],u=j%W,v=(j/W)|0
   x+=u+.5;y+=v+.5
   if(!u||!v||u===W-1||v===W-1)rim++
   if(u)add(j-1)
   if(u<W-1)add(j+1)
   if(v)add(j-W)
   if(v<W-1)add(j+W)
  }
  area+=count
  if(count>=N*.013)parts.push({size:count/N,x:x/count/W,y:y/count/W,rim})
 }
 parts.sort((a,b)=>b.size-a.size)
 return {parts,fill:area/N}
}
const node=form=>({form,inputs:{}})
const distance=(p,q)=>Math.hypot(p.x-q.x,p.y-q.y)
function persists(data,level,range,parts){
 // Require a gap even at ~20% coverage and an interior at ~80%.
 for(const offset of [-.054,.054]){
  const other=groups(data,level+offset*range).parts
  if(other.length!==parts.length)return false
  for(const p of parts)if(!other.some(q=>distance(p,q)<.10&&q.size>p.size*.41))return false
 }
 return true
}
function seek(pick,r,n,prior,stable){
 const buf=new Float64Array(N)
 const goal=stable?.12+r()*.18:.10+r()*.29
 let best,score=Infinity,valid=0
 for(let attempt=0;attempt<(stable?900:450)&&valid<(stable?4:9);attempt++){
  const a=pick(broad),b=pick(broad)
  if(a.id===b.id||prior.has(a.id))continue
  try{audit([...a.nodes,...b.nodes,...['linearRemap','add','threshold'].map(node)])}catch{continue}
  const gain=stable?(r()<.5?-1:1):(r()<.5?-1:1)*(.25+r()*.85)*a.sd/b.sd
  for(let i=0;i<N;i++)buf[i]=a.layout[i]+gain*b.layout[i]
  const sorted=buf.slice().sort(),range=sorted[3400]-sorted[200]
  if(range<.1)continue
  const level=sorted[Math.floor(N*(1-goal))],{parts,fill}=groups(buf,level)
  if(parts.length!==n||fill<.075||fill>.45)continue
  const [p,q]=parts,ratio=p.size/q.size
  if(ratio<1.22||ratio>6||distance(p,q)<.24)continue
  const weight=parts.reduce((s,p)=>s+p.size,0)
  if(weight<fill*.79)continue
  if(stable){
   if(ratio<1.45||weight<fill*.91||q.size<.03)continue
   if(parts.some((a,i)=>parts.some((b,j)=>j<i&&distance(a,b)<.055+Math.sqrt(a.size/Math.PI)+Math.sqrt(b.size/Math.PI))))continue
   if(!persists(buf,level,range,parts))continue
  }
  const x=parts.reduce((s,p)=>s+p.size*p.x,0)/weight
  const y=parts.reduce((s,p)=>s+p.size*p.y,0)/weight
  const loss=Math.abs(Math.log(ratio/2.35))*.2+Math.hypot(x-.5,y-.5)+
   parts.reduce((s,p)=>s+p.rim,0)*.007+(1-weight/fill)+Math.abs(fill-goal)
  if(loss<score){
   score=loss
   best={a,b,gain,level,range,parts,fill}
  }
  valid++
 }
 return best
}
function compose(pick,r,seed,count,prior,stable){
 const palette=samplePalette((seed^0x53a9c271)>>>0).palette
 let last
 for(let trial=0;trial<12;trial++){
  const plan=seek(pick,r,count,prior,stable)
  if(!plan)continue
  const {a,b,gain,level,range,parts,fill}=plan
  for(let j=0;j<40;j++){
   const detail=pick(fine)
   if([a.id,b.id].includes(detail.id))continue
   const nodes=[]
   const op=(form,inputs,params={},channel='field')=>{
    nodes.push({form,inputs,params});return (nodes.length-1)+'.'+channel
   }
   const graft=p=>{
    const at=nodes.length
    const ref=x=>x.replace(/^\d+/,i=>Number(i)+at)
    for(const n of p.nodes)op(n.form,Object.fromEntries(Object.entries(n.inputs).map(([k,x])=>[k,ref(x)])),n.params)
    return ref(p.port)
   }
   const fieldA=graft(a),fieldB=graft(b)
   const tilt=stable?(gain<0?op('invert',{a:fieldB}):fieldB):op('linearRemap',{a:fieldB},{inputMin:0,inputMax:1,outputMin:0,outputMax:gain})
   const terrain=op('add',{a:fieldA,b:tilt})
   let support=op('threshold',{a:terrain},{amount:level+(stable&&gain<0?1:0),sharpness:(stable?26+14*r():8+24*r())/range})
   const route=stable?'persistent':pick(['surface','surface','outline','paper'])
   if(route==='outline')support=op('ridge',{a:support})
   let grain=graft(detail)
   if(stable)grain=op('linearRemap',{a:grain},{inputMin:0,inputMax:1,outputMin:.24+.32*r(),outputMax:1})
   const material=stable?pick(['applyPalette','applyPalette','relief','glaze']):pick(['applyPalette','relief','relief','glaze','iridescent'])
   const inverted=r()<.5
   const colors=route==='paper'?palette.inkColors:inverted?[...palette.colors].reverse():palette.colors
   const field=route==='paper'?grain:op('multiply',{a:support,b:grain})
   const source=bank[detail.id][detail.j]
   const params=source.form===material?{...source.params,colors}:{colors}
   let color=op(material,{field},params,'color')
   if(route==='paper'){
    const background=op('solidColor',{},{color:palette.ground.slice(1).match(/../g).map(x=>parseInt(x,16)/255)},'color')
    color=op('composite',{foreground:color,background,mask:support},{opacity:1,blend:'normal'},'color')
   }
   op('art',{color},{seed},'art')
   try{
    audit(nodes)
    const g=compile(nodes)
    assertDistinctBlends(g)
    prior.add(a.id)
    g.colorPalette=palette
    g.lineage={kind:'keeper-forest',seed,experiment:'groups',route,parts,fill,gain,level,
     parents:[a.id,b.id,detail.id],forms:nodes.map(n=>n.form),edges:nodes.flatMap(n=>Object.entries(n.inputs).map(([k,x])=>nodes[parseInt(x)].form+'>'+k+'>'+n.form))}
    return g
   }catch(e){last=e}
  }
 }
 throw last??Error('No spatial solution')
}
// Keep the native frame local to the final image. A source for another
// graph or a repeated tile may actually need wraparound lighting.
export function frameLights(g){
 if(g.version!==2||g.lineage?.kind!=='keeper-forest')return g
 const paint=g.images.at(-1)
 if(paint?.kind!=='paint')return g
 const stages=[...(paint.pipeline??[]),...(g.pipeline??[])]
 for(const stage of stages.reverse()){
  if(['transform','deform'].includes(stage.op))return g
  if(['relief','iridescent'].includes(stage.op))stage.normalBoundary='frame'
 }
 if(['relief','iridescent'].includes(paint.treatment))paint.normalBoundary='frame'
 return g
}
export function portfolio(v,batch,keySeed=v){
 const r=rng(13901*keySeed),pick=a=>a[Math.floor(r()*a.length)]
 const slots=shuffle([...batch.keys()],r),seen=new Set()
 const planned=v>=1419?23:v>=1410?19:v>=1401?16:v>1354?14:24
 const groups=v>=1378?0:v>=1371?4:planned
 for(let k=0;k<groups;k++)batch[slots[k]]=compose(pick,r,43000000+64*keySeed+k,k%3===0?3:2,seen,v>=1354)
 // Mix counterexamples back in to keep alternative orderings in play.
 // Up to 128 seed offsets per routing panel. Preserve the old stride for replay.
 const all=pairs(310000+(v>=1410?keySeed*2:keySeed))
 // Keep all four spatial families and both hybrid methods represented.
 // Draw different donors for each.
 const options=v>=1401?['hyperbolic','logPolar','wallpaper','dihedral','shade','multiscale']
  .flatMap((mode,i)=>all.filter(([g])=>g.lineage.mode===mode).slice(0,(v>=1454?[4,3,2,2,2,1]:v>=1410?[4,3,2,2,3,2]:[4,3,3,2,4,4])[i])):all.slice(0,12)
 if(v>=1371){
  const used=new Set(options.flatMap(([g])=>g.lineage.signals.map(s=>s.id)))
  for(let k=0;k<groups;k++)for(const id of batch[slots[k]].lineage.parents)used.add(id)
  const prints=v>=1401?8:v>=1378?6:10
  for(let k=0;k<prints;k++){
   const print=counterchange(51000000+64*keySeed+k,broad,used)
   // Preserve the original mapping if a donor already uses difference.
   const compatible=!print.lineage.forms.includes('difference')
   batch[slots[groups+k]]=v>=1380&&compatible?edgeChange(print):print
  }
  const faceted=v>=1410?5:v>=1388?4:0
  const extra=v>=1419?8:v>=1410?4:0
  for(let k=0;k<planned-groups-prints-faceted-extra;k++){
   if(v>=1464||v>=1446&&k!==keySeed%2)continue
   const mode=['solid','rim','steps','solid','solid','rim','steps','solid'][k]
   batch[slots[groups+prints+k]]=cast(61000000+64*keySeed+k,broad,signals,used,mode)
  }
  for(let k=0;k<faceted;k++){
   const route=v>=1410?['plain','body','light','plain','body'][k]:v>=1401?['plain','body','light','plain'][k]:['plain','light','body','light'][k]
   batch[slots[planned-faceted-extra+k]]=facet(72000000+64*keySeed+k,used,route)
  }
  if(v>=1419){
   // Reserve the most restricted donor pool first. Keep the broad
   // sweeps, unequal clusters and free keeper contours separate.
   for(let k=0;k<3;k++){
    const path=currentPath(172000000+64*keySeed+k,used)
    batch[slots[planned-8+k]]=v>=1427&&k<2?finer(path):path
   }
   for(const [k,mode] of ['banks','islands'].entries())
    batch[slots[planned-5+k]]=tide(193000000+64*keySeed+k,used,mode)
   for(const [k,habit] of ['drift',keySeed%2?'angular':'spray'].entries()){
    if(v>=1446&&k!==Math.floor(keySeed/2)%2)continue
    batch[slots[planned-3+k]]=bough(113000000+64*keySeed+k,used,habit,true)
   }
   batch[slots[planned-1]]=tiling(133000000+64*keySeed,used,'across',true)
   if(v>=1434){
    const next=planned+options.length
    batch[slots[next]]=orbitDrawing(221000000+64*keySeed+1,used,true)
    for(let k=0;k<4;k++)
     batch[slots[next+1+k]]=fiberDrawing(248000000+64*keySeed+k,used,k<2||k===2&&keySeed%2===0)
    if(v>=1446){
     // Exchange one fracture for a travelling branch contour. Reuse a
     // cast position and two free positions for three interlocked fields.
     const branch=planned-2-Math.floor(keySeed/2)%2
     batch[slots[branch]]=sweep(basin(301000000+64*keySeed,used,false))
     const positions=[groups+prints+1-keySeed%2,next+5,next+6]
     if(v>=1454){
      // Two fewer routed surfaces leave room for a second tiling and a
      // fourth current. Keep one each of the three new constructions.
      batch[slots[next+7]]=tiling(133000000+64*keySeed+1,used,'across',true)
      batch[slots[next+8]]=finer(currentPath(172000000+64*keySeed+3,used))
      batch[slots[positions[0]]]=inlet(376000000+64*keySeed,used,keySeed%2===0)
      batch[slots[positions[1]]]=wake(inlet(376000000+64*keySeed+1,used,true))
      batch[slots[positions[2]]]=plume(vein(392000000+64*keySeed,used,true))
      if(v>=1475&&v<1486){
       // Keep one partition. Trade the repeated window and plain contour
       // for one open cavity and one drawing with loose rotational detail.
       batch[slots[next+9]]=panes(434000000+64*keySeed,used,true)
       batch[slots[groups+prints+keySeed%2]]=frameThreads(halo(540000000+64*keySeed,used,false,true))
       batch[slots[next+10]]=frameThreads(threads(510000000+64*keySeed,used,false))
      }else if(v>=1464){
       // Two irregular partitions and one unequal cluster take the
       // cast position and two free positions. No extra shuffle calls.
       batch[slots[groups+prints+keySeed%2]]=strata(458000000+64*keySeed,used,false)
       for(let k=0;k<2;k++)
        batch[slots[next+9+k]]=panes(434000000+64*keySeed+k,used,true)
      }
     }else for(const [k,pos] of positions.entries())
      batch[slots[pos]]=crossing(321000000+64*keySeed+k,used,k!==2)
    }
   }else if(v>=1427){
    // Assign the three positions after the routing draws. Preserve
    // the other methods' donor choices and the shuffle stream.
    for(let k=0;k<3;k++){
     const loose=k===1||k===2&&keySeed%2===0
     batch[slots[planned+options.length+k]]=orbitDrawing(221000000+64*keySeed+k,used,loose)
    }
   }
  }else if(v>=1410){
   // Give the new silhouettes four places in an otherwise mixed batch.
   for(const [k,habit] of ['drift','angular','spray'].entries())
    batch[slots[planned-4+k]]=bough(113000000+64*keySeed+k,used,habit,true)
   batch[slots[planned-1]]=tiling(133000000+64*keySeed,used,'across',true)
  }
 }else if(v>=1368){
  const grounds=all.slice(12).filter(([g])=>g.version===2).map(pair=>pair.find(g=>g.lineage.label==='before paint'))
  // Replace incompatible grounds in their own slots, preserving completed draws on retry.
  const spare=grounds.slice(10).filter(canPlace)
  for(const [k,candidate] of grounds.slice(0,10).entries()){
   const base=canPlace(candidate)?candidate:spare.shift()
   if(!base)continue
   base.lineage.experiment='quiet-base'
   batch[slots[k+4]]=base
  }
 }
 for(const [k,pair] of options.entries()){
  const prefer=pair[0].version===3?'fine first':'before paint'
  batch[slots[k+planned]]=r()<.8?pair.find(g=>g.lineage.label===prefer):pair.find(g=>g.lineage.label!==prefer)
 }
 if(v>=1486){
  // Start from 1464, keep both partitions, and preserve the random
  // stream of the 62 unaffected pictures even on donor retries.
  const contour=batch.findIndex(g=>g.lineage.experiment==='strata')
  const repeats=batch.flatMap((g,i)=>g.lineage.experiment==='routing'&&g.lineage.mode==='wallpaper'?[i]:[])
  if(contour<0||repeats.length!==2)throw Error('Missing contour or wallpaper')
  const used=new Set(batch.flatMap(g=>(g.lineage.signals??[]).map(s=>s.id)))
  batch[contour]=ore(595000000+64*keySeed,used,false)
  batch[repeats[keySeed%2]]=shoal(617000000+64*keySeed,used,false,true)
 }
 if(v>=1495){
  // Leave both wallpaper and multiscale in circulation on alternate
  // keys. Keep two of the three spiral projections and the free draws.
  const routes=mode=>batch.flatMap((g,i)=>g.lineage.experiment==='routing'&&g.lineage.mode===mode?[i]:[])
  const spiral=routes('logPolar'),secondary=routes(keySeed%2?'wallpaper':'multiscale')
  if(spiral.length!==3||secondary.length!==1)throw Error('Missing projection')
  const used=new Set(batch.flatMap(g=>(g.lineage.signals??[]).map(s=>s.id)))
  batch[secondary[0]]=eclipse(681000000+64*keySeed,used,true,true)
  batch[spiral[keySeed%3]]=cinder(711000000+64*keySeed,used,false)
 }
 if(v>=1506){
  // Both displaced routes remain represented. Choose the two replacements
  // only after finishing the 1495 stream, including source reservations.
  const used=new Set(batch.flatMap(g=>(g.lineage.signals??[]).map(s=>s.id)))
  const index=mode=>{
   const slots=batch.flatMap((g,i)=>g.lineage.experiment==='routing'&&g.lineage.mode===mode?[i]:[])
   if(slots.length!==2)throw Error('Missing second '+mode)
   return slots[keySeed%2]
  }
  batch[index('logPolar')]=plumage(790000000+64*keySeed,used,false,'seams',v>=1513?'direct':false)
  batch[index('shade')]=frond(810000000+64*keySeed,used,keySeed%4!==1,keySeed%2===0)
 }
 if(v>=1520){
  // One of two dihedrals and one of four hyperbolic projections. Keep
  // both spatial families, the sixteen free positions and the old RNG.
  const used=new Set(batch.flatMap(g=>(g.lineage.signals??[]).map(s=>s.id)))
  for(const [i,mode] of ['dihedral','hyperbolic'].entries()){
   const slots=batch.flatMap((g,j)=>g.lineage.experiment==='routing'&&g.lineage.mode===mode?[j]:[])
   if(slots.length!==(i?4:2))throw Error('Missing '+mode)
   batch[slots[keySeed%slots.length]]=shale(850000000+64*keySeed+i,used,true,true,(i+keySeed)%2===0)
  }
 }
 if(v>=1527){
  // Reserve two of sixteen free draws, rotating through each half.
  // No changes to routing, named constructions or the base RNG.
  const free=batch.flatMap((g,i)=>'current' in g.lineage?[i]:[])
  if(free.length!==16)throw Error('Missing free positions')
  const used=new Set(batch.flatMap(g=>(g.lineage.signals??[]).map(s=>s.id)))
  batch[free[keySeed%8]]=embers(912000000+64*keySeed,used,true)
  batch[free[8+(keySeed*5+3)%8]]=tension(912000001+64*keySeed,used,true,false,true)
 }
 if(v>=1543){
  // Rotate one of the two panes and one of the two eroded silhouettes.
  // Keep all donors reserved until after the old draws have been built.
  const used=new Set(batch.flatMap(g=>(g.lineage.signals??[]).map(s=>s.id)))
  const slot=(kind,k)=>{
   const found=batch.flatMap((g,i)=>g.lineage.experiment===kind?[i]:[])
   if(found.length!==2)throw Error('Missing '+kind)
   return found[k%2]
  }
  batch[slot('panes',keySeed)]=nacre(924000000+64*keySeed,used,'cut')
  batch[slot('shale',Math.floor(keySeed/2))]=tug(924000001+64*keySeed,used,true,true,true)
 }
 if(v>=1546)batch.forEach(slate)
 if(v>=1556){
  // Keep the moving inlet, seven graphic prints, and the free forest.
  // Retain all prior reservations until both new drawings are built.
  const used=new Set(batch.flatMap(g=>(g.lineage.signals??[]).map(s=>s.id)))
  const cove=batch.findIndex(g=>g.lineage.experiment==='inlet'&&g.lineage.mode!=='wake')
  const prints=batch.flatMap((g,i)=>g.lineage.experiment==='counterchange'?[i]:[])
  if(cove<0||prints.length!==8)throw Error('Missing inlet or print')
  batch[cove]=lantern(951000000+64*keySeed,used,'middle')
  batch[prints[keySeed%8]]=garden(951000001+64*keySeed,used,'copy',true)
 }
 if(v>=1570){
  // Give up one recurring print and alternate the remaining branch and
  // pane. Keep all fourteen unscripted graphs and the prior seed stream.
  const used=new Set(batch.flatMap(g=>(g.lineage.signals??[]).map(s=>s.id)))
  const prints=batch.flatMap((g,i)=>g.lineage.experiment==='counterchange'?[i]:[])
  const spot=batch.findIndex(g=>g.lineage.experiment===(keySeed%2?'panes':'bough'))
  if(prints.length!==7||spot<0)throw Error('Missing print, branch or pane')
  batch[prints[keySeed%7]]=continent(968000000+64*keySeed,used,'floor')
  batch[spot]=tidal(968000001+64*keySeed,used,false,true)
 }
 if(v>=1580){
  // Rotate through the four fiber positions, preserving all earlier draws
  // and their source reservations, including the outgoing program.
  const used=new Set(batch.flatMap(g=>(g.lineage.signals??[]).map(s=>s.id)))
  const fabric=batch.flatMap((g,i)=>g.lineage.experiment==='fibers'?[i]:[])
  if(fabric.length!==4)throw Error('Expected four fiber positions')
  const seed=979000000+64*keySeed
  const curves=whorl(seed,used,true,v>=1590?periodicSource(seed):undefined)
  batch[fabric[keySeed%4]]=v>=1582?shorterRest(curves):curves
 }
 // Isolated trial. Its matched drawings lost both color and preference.
 // Later revisions inherit the v1591 silhouette until a better trial wins.
 if(v===1600&&keySeed%3!==0){
  // Keep the eroded silhouettes on one page in three. Retain all prior
  // reservations including the outgoing program and all free positions.
  const used=new Set(batch.flatMap(g=>(g.lineage.signals??[]).map(s=>s.id)))
  const where=batch.findIndex(g=>g.lineage.experiment==='shale')
  if(where<0)throw Error('Missing eroded silhouette')
  batch[where]=spool(1070000000+keySeed*64,used,true)
 }
 if(v>=1610&&keySeed%4===1){
  // Alternate the two odd pages. The other keeps its original branch.
  const where=batch.findIndex(g=>g.lineage.experiment==='bough')
  if(where<0)throw Error('No branch position')
  const used=new Set(batch.flatMap(g=>(g.lineage.signals??[]).map(s=>s.id)))
  batch[where]=leading(1144200000+keySeed*64,used,true,true)
 }
 if(v>=1620&&keySeed%2===0){
  // One rotating hyperbolic position on even pages. Keep all three
  // on odd pages. Reserve the outgoing sources as well.
  const routes=batch.flatMap((g,i)=>g.lineage.experiment==='routing'&&g.lineage.mode==='hyperbolic'?[i]:[])
  if(routes.length!==3)throw Error('Missing third projection')
  const used=new Set(batch.flatMap(g=>(g.lineage.signals??[]).map(s=>s.id)))
  const sea=foreshore(1178500000+keySeed*64,used,true,true)
  batch[routes[(keySeed/2)%3]]=sea
 }
 // A single eroded silhouette on even pages. Keep the old random
 // stream and reserve its sources as well as all surviving sources.
 if(v===1630&&keySeed>=200000&&keySeed%2===0){
  const where=batch.findIndex(g=>g.lineage.experiment==='shale')
  if(where<0)throw Error('Missing shale position')
  const used=new Set(batch.flatMap(g=>(g.lineage.signals??[]).map(s=>s.id)))
  const reach='fringe'
  batch[where]=grazingLight(plumes(1248600000+keySeed*64,used,true,reach,true))
 }
 // Preserve the live 1640 batch which predates adoption. Reserve outgoing
 // donors and also the stipple donor displaced by the growth curve.
 if((v>1640||v===1640&&keySeed>=200000)&&keySeed%2===0){
  const where=batch.findIndex(g=>g.lineage.experiment==='shale')
  if(where<0)throw Error('Missing shale for contour study')
  const used=new Set(batch.flatMap(g=>(g.lineage.signals??[]).map(s=>s.id)))
  batch[where]=silk(lodestar(1326400000+keySeed*64,used,true),used)
 }
 // Candidate only. On odd pages trade one of two raised facets for the
 // cross-current drawing. Hold the displaced donor out of the new graph.
 if(v===1650&&keySeed>=200000&&keySeed%2===1){
  const where=batch.flatMap((g,i)=>g.lineage.experiment==='facets'&&g.lineage.mode==='body'?[i]:[])
  if(where.length!==2)throw Error('Expected two raised facets')
  const used=new Set(batch.flatMap(g=>(g.lineage.signals??[]).map(s=>s.id)))
  const index=where[Math.floor(keySeed/2)%2]
  batch[index]=colorZones(millet(1343000000+keySeed*64,used,false))
 }
 // Separate audition. Leave all facets, including both body drawings.
 if(v===1660&&keySeed>=200000&&keySeed%2===0){
  const index=centralFold(batch,keySeed)
  const used=new Set(batch.flatMap(g=>(g.lineage.signals??[]).map(s=>s.id)))
  batch[index]=colorZones(millet(1384200000+keySeed*64,used,false))
 }
 // Use one of three structures on even keys. Keep the shade graft on odd keys.
 if(v>=1670&&keySeed%2===0){
  const where=batch.findIndex(g=>g.lineage.experiment==='routing'&&g.lineage.mode==='shade')
  if(where<0)throw Error('Missing shade position')
  const reserved=new Set(batch.flatMap(g=>[...(g.lineage.parents??[]),...(g.lineage.signals??[]).map(s=>s.id)]))
  batch[where]=casement(keySeed,reserved)
 }
 // On odd keys, alternate which raised facet gives up its place.
 if(v>=1680&&keySeed%2===1){
  const slots=batch.flatMap((g,i)=>g.lineage.experiment==='facets'&&g.lineage.mode==='body'?[i]:[])
  if(slots.length!==2)throw Error('Missing raised facet')
  const reserved=new Set(batch.flatMap(g=>[...(g.lineage.parents??[]),...(g.lineage.signals??[]).map(s=>s.id)]))
  batch[slots[Math.floor(keySeed/2)%2]]=flint(1571100000+64*keySeed,reserved)
 }
 // Alternate the paired banks with two keeper fields on even pages. Keep every outgoing donor reserved.
 if(v>=1690&&keySeed%2===0){
  const index=batch.findIndex(g=>g.lineage.experiment==='tides'&&g.lineage.mode==='banks')
  if(index<0)throw Error('Missing banks position')
  const reserved=new Set(batch.flatMap(g=>[...(g.lineage.parents??[]),...(g.lineage.signals??[]).map(s=>s.id)]))
  batch[index]=islets(1629000000+65*keySeed,reserved,false,true)
 }
 // On alternating pages keep one unbroken orbit and exchange the other
 // for a set of contours. Even pages retain both the orbit and Islets.
 if(v>=1700&&keySeed%2===1){
  const index=batch.findIndex(g=>g.lineage.experiment==='orbit'&&g.lineage.mode==='turn')
  if(index<0)throw Error('Missing turning orbit')
  const reserved=new Set(batch.flatMap(g=>[...(g.lineage.parents??[]),...(g.lineage.signals??[]).map(s=>s.id)]))
  batch[index]=coast(keySeed,reserved)
  // Reserve the orbit and both original coast sources. Only change
  // the order of selection, retaining the color and brush seeds.
  if(v===1720&&keySeed>=200000)batch[index]=selvedge(keySeed,reserved)
 }
 // Test two ways to construct a sector in one of the routed positions.
 // Keep the existing dihedral on the intervening pages.
 if(v===1710&&keySeed>=200000&&keySeed%2===0){
  const index=batch.findIndex(g=>g.lineage.experiment==='routing'&&g.lineage.mode==='dihedral')
  if(index<0)throw Error('Missing dihedral position')
  const reserved=new Set(batch.flatMap(g=>[...(g.lineage.parents??[]),...(g.lineage.signals??[]).map(s=>s.id)]))
  const seed=1910000000+65*keySeed
  const replacement=keySeed%4===0?parterre(seed,reserved,false):radii(seed,reserved,true)
  replacement.lineage.method=replacement.lineage.experiment
  replacement.lineage.experiment='tessera'
  batch[index]=replacement
 }
 // Offer one large crossing shape against a reflected repeat. Rotate
 // which of the two smaller hyperbolic tilings it replaces.
 if(v>=1730&&keySeed%2===0){
  const tilings=batch.flatMap((g,i)=>g.lineage.experiment==='tiling'&&g.lineage.mode==='across'?[i]:[])
  if(tilings.length!==2)throw Error('Expected two tilings')
  const reserved=new Set(batch.flatMap(g=>[...(g.lineage.parents??[]),...(g.lineage.signals??[]).map(s=>s.id)]))
  batch[tilings[keySeed%4===0?0:1]]=damask(1981000000+65*keySeed,reserved,false)
 }
 // Test a broken opening in place of a masked facet, using fresh sources.
 if(v>=1740&&keySeed%2===1){
  const index=batch.findIndex(g=>g.lineage.experiment==='facets'&&g.lineage.mode==='light')
  if(index<0)throw Error('Missing lit facet')
  const reserved=new Set(batch.flatMap(g=>[...(g.lineage.parents??[]),...(g.lineage.signals??[]).map(s=>s.id)]))
  batch[index]=penumbra(2021000000+71*keySeed,reserved,false)
 }
 // One opening on alternating pages. Keep the other 63 programs intact.
 if(v>=1750&&keySeed%2===1){
  const where=batch.findIndex(g=>keySeed%4===3?g.lineage.experiment==='bough':
   g.lineage.experiment==='routing'&&g.lineage.mode==='shade')
  if(where<0)throw Error('Missing branch or shade position')
  const reserved=new Set(batch.flatMap(g=>[...(g.lineage.parents??[]),...(g.lineage.signals??[]).map(s=>s.id)]))
  batch[where]=oxbow(2053000000+73*keySeed,reserved,true)
 }
 // Compare fields with local color against one of the metallic planes.
 if(v===1760&&keySeed>=200000&&keySeed%2===0){
  const where=batch.findIndex(g=>g.lineage.experiment==='ore'&&g.lineage.mode==='plane')
  if(where<0)throw Error('Missing metallic plane')
  const reserved=new Set(batch.flatMap(g=>[...(g.lineage.parents??[]),...(g.lineage.signals??[]).map(s=>s.id)]))
  batch[where]=sorrel(2081000000+79*keySeed,reserved,true)
 }
 if(v>=1398)batch.forEach(frameLights)
 return batch
}
