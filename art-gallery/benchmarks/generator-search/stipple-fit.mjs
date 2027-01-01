// Dot placement samples a 192-square driver in both the native and
// preview engines. Model the area surviving the actual coverage reader.
import {context,field} from '../../dist/fields.js'
import {renderPrograms} from '../../dist/program-format.js'
import {operationSettings} from '../../dist/operation-settings.js'
import {validateProgram} from '../../dist/hybrid-genome.js'
import {assertDistinctBlends} from '../../dist/guided-blends.js'
import {auditGallery} from './flock-audit.mjs'

function chain(g){
 const p=g.images?.[0]
 if(g.images?.length!==1||p.kind!=='paint'||p.treatment!=='applyPalette'||p.mask)return
 let read=p.alpha,level
 if(p.alpha===1&&p.field?.op==='normalize'&&p.field.a?.op==='advect'&&p.field.a.a?.op==='threshold'){
  level=p.field.a.a
  read=level.a
 }
 if(read?.op!=='patternChannel'||read.channel!=='coverage'||read.source?.op!=='stipplePattern')return
 const pattern=read.source,a=pattern.field
 if(level?(a?.op!=='branches'||a.channel!=='age'||a.driver||a.flow):
  (a?.op!=='distanceTransform'||a.a?.op!=='tiles'||a.a.channel!=='orientation'))return
 return {pattern,level}
}
export function stippleFit(g){
 const l=g.lineage
 if(g.version!==2||l?.kind!=='keeper-forest'||l.experiment||l.forms.includes('linearRemap')||!chain(g))return g
 const read=chain(renderPrograms(g))
 if(!read)return g
 const {pattern,level}=read
 if(level&&l.forms.includes('distanceTransform'))return g
 const index=l.forms.indexOf('stipplePattern'),edge=l.edges.indexOf(pattern.field.op+'>field>stipplePattern')
 if(index<0||edge<0||l.edges.filter(e=>e.startsWith('stipplePattern>')).length!==1)return g
 const x=field(pattern.field,{...context(192),nativeResolution:true}).slice().sort()
 const mean=x.reduce((s,v)=>s+Math.max(0,Math.min(1,v)),0)/x.length
 if(!(mean>0&&mean<.055&&x[0]<x.at(-1)))return g
 const {dotCount,dotOpacity,radiusMin,radiusRange}=operationSettings(pattern)
 // A dot is a cone. Integrate for alpha, or take its cross section at
 // the threshold. This is a sparse approximation before flow transport.
 let area=0
 for(let i=0;i<32;i++)area+=Math.PI*(Math.max(.65,radiusMin+radiusRange*(i+.5)/32)/420)**2/32
 const fraction=level?Math.max(0,1-level.amount/dotOpacity)**2:dotOpacity/3
 const support=mean*dotCount*area*fraction
 if(!(support>0&&support<.009))return g
 const out=structuredClone(g),dot=chain(out).pattern,line=out.lineage
 const insert=(op,params)=>{
  const prev=dot.field.op
  dot.field={op,...params,a:dot.field}
  line.forms.splice(line.forms.indexOf('stipplePattern'),0,op)
  const i=line.edges.indexOf(prev+'>field>stipplePattern')
  line.edges.splice(i,1,prev+'>a>'+op,op+'>field>stipplePattern')
 }
 if(level){
  // Use the halo of each branch. Keep open areas between separate limbs.
  if(x[Math.floor(x.length*.99)]<.1)return g
  insert('distanceTransform',{threshold:.095})
  insert('linearRemap',{inputMin:0,inputMax:.037,outputMin:1,outputMax:0})
  dot.dotCount=Math.max(dotCount,25800)
  dot.radiusMin=Math.max(1.03,radiusMin)
  dot.radiusRange=Math.max(1.62,radiusRange)
 }else{
  const high=x[Math.floor(x.length*.93)]
  if(!(high>.005&&x[0]<0))return g
  insert('linearRemap',{inputMin:.12*high,inputMax:high,outputMin:0,outputMax:1})
  dot.dotCount=Math.max(dotCount,19800)
  dot.radiusMin=Math.max(.94,radiusMin)
  dot.radiusRange=Math.max(1.16,radiusRange)
 }
 line.stippleFit={mean,support,driver:pattern.field.op}
 auditGallery(out)
 validateProgram(out);validateProgram(renderPrograms(out));assertDistinctBlends(out)
 return out
}
