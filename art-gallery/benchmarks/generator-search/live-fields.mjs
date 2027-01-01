// Preserve a spatial signal at scalar inputs. Never rank finished images.
import {geometry} from '../../dist/structures.js'
import {fitWallpaper,fitMappings} from './wallpaper-fit.mjs'
import {fitDistance} from './reachable-distance.mjs'
import {fitMaterial} from './material-span.mjs'
import {fitTime} from './reaction-time.mjs'
import {fitLevel} from './iso-level.mjs'
import {fitSector} from './sector-fit.mjs'
import {firstLines} from './firstlines.mjs'
import {readerLight} from './reader-light.mjs'
import {stippleFit} from './stipple-fit.mjs'
import {retrace} from './retrace.mjs'
import {renderPrograms} from '../../dist/program-format.js'
import {context,field} from '../../dist/fields.js'
import {validateProgram} from '../../dist/hybrid-genome.js'
import {assertDistinctBlends} from '../../dist/guided-blends.js'

function ops(g,name){
 const found=new Set(),seen=new Set()
 function visit(o){
  if(!o||typeof o!=='object'||seen.has(o))return
  seen.add(o)
  if(o.op===name)found.add(o)
  for(const v of Object.values(o))visit(v)
 }
 visit(g)
 return [...found]
}
export function liveFields(g,revision=1376){
 if(revision>=1495)fitWallpaper(g)
 if(revision>=1507)fitMappings(g)
 if(revision>=1439&&g.lineage?.kind==='keeper-forest'&&g.lineage.experiment==='routing')fitTiles(g,revision)
 // All other checks only change free forest graphs. Keep measured fragments and their
 // recorded scalar layouts, as well as all learned graphs, untouched.
 if(g.lineage?.kind!=='keeper-forest'||g.lineage.experiment)return g
 if(revision>=1438)fitTiles(g,revision)
 if(revision>=1421)fitLevel(g)
 if(revision>=1647&&g.lineage.forms?.includes('transform/dihedral/scalar')){
  const restored=fitSector(g)
  if(restored!==g)Object.assign(g,restored)
 }
 const repairs=[]
 // A nearly invisible overlay sometimes becomes the only layer after a
 // splice. Keep real compositing, masks and nested scalar readers intact.
 const sole=g.version===2&&g.images?.length===1?g.images[0]:null
 if(revision>=1386&&sole?.kind==='paint'&&sole.treatment==='applyPalette'&&
    !sole.mask&&typeof sole.alpha==='number'&&sole.alpha<.1){
  repairs.push({material:sole.treatment,fromAlpha:sole.alpha,toAlpha:1})
  sole.alpha=1
 }
 for(const reader of ops(g,'artworkChannel')){
  const layers=reader.artwork?.images
  if(reader.channel!=='coverage'||layers?.length!==1)continue
  const paint=layers[0]
  if(paint.kind!=='paint'||paint.alpha!=null&&typeof paint.alpha!=='number'||paint.mask)continue
  // Coverage of an opaque material is constant. Never change mark
  // coverage or the coverage of a material with a spatial alpha.
  reader.channel='luminance'
  repairs.push({material:paint.treatment,channel:'luminance'})
 }
 const reactions=ops(g,'reaction')
 if(reactions.length===1){
  const raw=reactions[0],input=ops(renderPrograms(g),'reaction')[0]
  const varying=n=>{
   const data=field(n,{...context(900),nativeResolution:true})
   return data.some(x=>x!==data[0])
  }
  if(input&&!varying(input)){
   // Stop the same trajectory earlier if its final state is uniform.
   // The first varying checkpoint wins, regardless of appearance.
   for(let t=Math.floor(input.iterations/3);t>0;t=Math.floor(t/3)){
    if(!varying({...input,iterations:t}))continue
    repairs.push({op:'reaction',from:input.iterations,to:t})
    raw.iterations=t
    break
   }
  }
 }
 if(revision>=1521&&sole?.kind==='paint'&&!sole.mask){
  // A single step can collapse an entire luminance reader into a
  // constant. Check the complete mapped height, including repeats.
  const t=ops(sole.field,'terrace')
  if(t.length===1&&t[0].levels===1&&t[0].a.op==='artworkChannel'){
   const carriesStructure=()=>{
    const src=renderPrograms(g).images[0].field
    const values=field(src,{...context(900),nativeResolution:true})
    return values.some(x=>Math.abs(x-values[0])>1e-6)
   }
   if(!carriesStructure()){
    for(let level=2;level<=8;level++){
     t[0].levels=level
     if(carriesStructure()){
      repairs.push({op:'terrace',from:1,to:level})
      break
     }
     t[0].levels=1
    }
   }
  }
 }
 if(revision>=1530&&sole?.kind==='paint'&&!sole.mask){
  const main=sole.field
  if(main?.op==='normalize'){
   const reader=main.a?.op==='advect'?main.a.a:main.a
   const src=reader?.artwork,layer=src?.images?.[0]
   if(reader?.op==='artworkChannel'&&reader.channel==='luminance'&&src.images.length===1&&
      !src.pipeline?.length&&!src.effects?.length&&!layer.pipeline?.length&&!layer.mask&&
      layer.treatment==='relief'&&!layer.normalBoundary){
    // A wrapped normal can put the entire tonal range into the
    // outer band. Test the light before the transport and remapping.
    const n=900,values=field(reader,{...context(n),nativeResolution:true})
    // The native normal samples n/192 pixels away. Retain the original
    // one-pixel diagnostic only for replay of 1530 and 1531.
    const margin=revision>=1532?Math.ceil(n/192):1
    let lo=Infinity,hi=-Infinity,innerLo=Infinity,innerHi=-Infinity
    for(let k=0;k<values.length;k++){
     const v=values[k]
     lo=Math.min(lo,v);hi=Math.max(hi,v)
     if(k<margin*n||k>=n*(n-margin)||k%n<margin||k%n>=n-margin)continue
     innerLo=Math.min(innerLo,v);innerHi=Math.max(innerHi,v)
    }
    if(innerHi>innerLo&&innerHi-innerLo<.02*(hi-lo)){
     layer.normalBoundary='frame'
     repairs.push({op:'relief',normalBoundary:'frame',innerSpan:innerHi-innerLo,span:hi-lo})
    }
   }
  }
  // A single available child can force the tip to oscillate between
  // two vertices. Test spatial support, independent of path length.
  const b=main?.op==='advect'?main.a:main
  if(b?.op==='branches'&&!b.driver&&!b.flow&&b.maxChildren===1){
   const {points}=geometry(b)
   const cells=new Set(points.map(([x,y])=>Math.min(15,Math.floor(16*x))+16*Math.min(15,Math.floor(16*y))))
   if(points.length>64&&cells.size<=10){
    b.maxChildren=2
    repairs.push({op:'branches',from:1,to:2,visited:cells.size})
   }
  }
 }
 if(repairs.length){
  g.lineage.repairs=repairs
  validateProgram(g);assertDistinctBlends(g)
 }
 if(revision>=1434){
  fitDistance(g)
  fitMaterial(g)
 }
 if(revision>=1446)fitTime(g)
 // The gallery trial v1660 was drawn before the missing centerline
 // was diagnosed. Keep its original 192 works exactly replayable.
 if(revision>=1658&&!(revision===1660&&g.lineage.gallery)&&
  sole?.treatment==='applyPalette'&&sole.field?.op==='normalize'&&
  sole.field.a?.op==='advect'&&sole.field.a.a?.op==='symmetry'&&
  sole.field.a.a.symmetry?.mode==='tile'&&sole.field.a.a.a?.op==='threshold'&&
  sole.field.a.a.a.a?.op==='growth'&&sole.field.a.a.a.a.channel==='region'){
  const restored=retrace(g)
  if(restored!==g)Object.assign(g,restored)
 }
 if(revision>=1681&&g.lineage.forms?.includes('stipplePattern')){
  const restored=stippleFit(g)
  if(restored!==g)Object.assign(g,restored)
 }
 if(revision>=1741&&g.lineage.forms?.includes('growth')){
  const restored=firstLines(g)
  if(restored!==g)Object.assign(g,restored)
 }
 if(revision>=1691&&g.lineage.forms?.includes('deform/twist')){
  const restored=readerLight(g)
  if(restored!==g)Object.assign(g,restored)
 }
 return g
}

function fitTiles(g,revision){
 const sole=g.version===2&&g.images?.length===1?g.images[0]:null
 // A dihedral map reads only a wedge of its source. The original
 // tile field can have many marks and still leave that wedge empty.
 const t=sole?.field
 if(revision>=1438&&sole?.kind==='paint'&&!sole.mask&&t?.op==='transform'&&
   t.symmetry?.mode==='dihedral'&&t.a?.op==='tiles'&&Number.isInteger(t.a.gridSize)){
  const from=t.a.gridSize
  function carriesMarks(){
   const node=renderPrograms(g).images[0].field
   const values=field(node,{...context(900),nativeResolution:true})
   return values.some(x=>x!==values[0])
  }
  if(!carriesMarks()){
   for(let k=from+1;k<=Math.min(from+3,64);k++){
    t.a.gridSize=k
    if(carriesMarks()){
     g.lineage.tileFit={from,to:k}
     validateProgram(g);assertDistinctBlends(g)
     break
    }
    t.a.gridSize=from
   }
  }
 }
}
