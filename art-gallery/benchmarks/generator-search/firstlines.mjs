// The centerline of a completely covered square can be empty. Use a
// level set of the same input only when there is no curve to grow.
import {field,context,contourCurves} from '../../dist/fields.js'
import {renderPrograms} from '../../dist/program-format.js'
import {validateProgram} from '../../dist/hybrid-genome.js'
import {assertDistinctBlends} from '../../dist/guided-blends.js'
import {audit} from './forest.mjs'
function find(g){
 const p=g.images?.[0]
 if(g.images?.length!==1||p.kind!=='paint'||p.mask)return
 const a=p.alpha,t=p.field
 if(p.treatment==='applyPalette'&&a?.op==='growth'&&a.channel==='orientation'&&
    a.initialContours?.op==='patternChannel'&&a.initialContours.channel==='value'&&
    a.initialContours.source?.op==='contourBands'&&a.initialContours.source.field?.op==='waves')return a
 if(p.treatment!=='relief'||t?.op!=='normalize'||t.a?.op!=='advect')return
 const n=t.a.a,s=n?.initialContours
 if(n?.op==='growth'&&n.channel==='orientation'&&s?.op==='deform'&&s.type==='twist'&&
    s.a?.op==='ridge'&&s.a.a?.op==='artworkChannel'&&s.a.a.channel==='luminance')return n
}
export function firstLines(g){
 const l=g.lineage
 if(g.version!==2||l?.kind!=='keeper-forest'||l.experiment||l.forms.includes('isocontour')||!find(g))return g
 const at=l.edges.findIndex(x=>x.endsWith('>initialContours>growth'))
 if(at<0||!l.forms.includes('growth'))return g
 const paint=renderPrograms(g).images[0]
 const source=(g.images[0].treatment==='relief'?paint.field.a.a:paint.alpha).initialContours
 if(!source)return g
 const ctx={...context(128),nativeResolution:true}
 if(contourCurves(source,ctx).length)return g
 const levels=field(source,ctx).slice().sort()
 if(!(levels[0]>=.25&&levels.at(-1)>levels[0]))return g
 // Sample the tail facing away from the broad plateau. Keep a finite
 // budget for growing the resulting paths rather than tracing every dot.
 const trough=source.op==='deform'
 for(let j=1;j<=12;j++){
  const offset=levels.length>>j
  const isoLevel=levels[trough?offset:levels.length-offset]
  if(!(isoLevel>levels[0]&&isoLevel<levels.at(-1)))continue
  const iso={op:'isocontour',a:source,isoLevel,width:.002}
  const paths=contourCurves(iso,ctx),points=paths.reduce((s,t)=>s+t.points.length,0)
  if(!paths.length||paths.length>24||points>384)continue
  const out=structuredClone(g),branch=find(out),line=out.lineage
  branch.initialContours={...iso,a:branch.initialContours}
  line.forms.splice(line.forms.indexOf('growth'),0,'isocontour')
  line.edges.splice(at,1,line.edges[at].split('>')[0]+'>a>isocontour','isocontour>initialContours>growth')
  line.firstLines={floor:levels[0],isoLevel,paths:paths.length,points,trough}
  audit(line.forms.map(form=>({form,inputs:{}})))
  validateProgram(out);validateProgram(renderPrograms(out));assertDistinctBlends(out)
  return out
 }
 return g
}
