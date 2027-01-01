// Raster centerlines can disappear when the entire material is above
// the thinning threshold. Only then trace a level of the same material.
import {context,field,contourCurves} from '../../dist/fields.js'
import {validateProgram} from '../../dist/hybrid-genome.js'
import {renderPrograms} from '../../dist/program-format.js'
import {assertDistinctBlends} from '../../dist/guided-blends.js'
import {audit} from './forest.mjs'

function trunk(g){
 let t=g.images?.[0]?.field
 if(g.images?.length!==1||g.images[0].kind!=='paint'||g.images[0].mask)return
 while(['normalize','advect','symmetry','threshold'].includes(t?.op))t=t.a
 const src=t?.initialContours
 if(t?.op==='growth'&&src?.op==='artworkChannel'&&src.channel==='luminance')return t
}
export function retrace(g){
 const l=g.lineage
 if(l?.kind!=='keeper-forest'||l.experiment||g.version!==2||!trunk(g)||l.forms.includes('isocontour'))return g
 const edge=l.edges.findIndex(e=>e.endsWith('>initialContours>growth'))
 if(edge<0||!l.forms.includes('growth'))return g
 const ctx={...context(900),nativeResolution:true}
 const src=trunk(renderPrograms(g))?.initialContours
 if(!src||contourCurves(src,ctx).length)return g
 const heights=field(src,{...ctx,n:128,cache:new Map()}).slice().sort()
 const lo=heights[0],hi=heights.at(-1)
 if(!(hi>lo&&lo>=.25))return g
 // Move from the median toward the peaks until there are at most
 // 16 paths in a 384-point budget. Never rank rendered alternatives.
 for(let k=1;k<=14;k++){
  const isoLevel=heights[heights.length-(heights.length>>k)]
  if(!(isoLevel>lo&&isoLevel<hi))continue
  const iso={op:'isocontour',a:src,isoLevel,width:.002}
  const curves=contourCurves(iso,ctx)
  if(!curves.length||curves.length>16||curves.reduce((s,c)=>s+c.points.length,0)>384)continue
  const out=structuredClone(g),node=trunk(out),line=out.lineage
  node.initialContours={...iso,a:node.initialContours}
  line.forms.splice(line.forms.indexOf('growth'),0,'isocontour')
  const source=line.edges[edge].split('>')[0]
  line.edges.splice(edge,1,source+'>a>isocontour','isocontour>initialContours>growth')
  line.retrace={lo,hi,isoLevel,paths:curves.length}
  audit(line.forms.map(form=>({form,inputs:{}})))
  validateProgram(out);validateProgram(renderPrograms(out));assertDistinctBlends(out)
  return out
 }
 return g
}
