// Two cases where an input can vary but still have little effect on a
// painting. Never change a nested luminance source or a composited layer.
import fs from 'node:fs'
import {context,field} from '../../dist/fields.js'
import {renderPrograms} from '../../dist/program-format.js'
import {validateProgram} from '../../dist/hybrid-genome.js'
import {assertDistinctBlends} from '../../dist/guided-blends.js'
import {audit} from './forest.mjs'
function target(g){
 if(g.version!==2||g.lineage?.kind!=='keeper-forest'||g.lineage.experiment||g.images?.length!==1)return
 const p=g.images[0]
 if(p.kind!=='paint'||p.mask||p.pipeline?.length||g.pipeline?.length)return
 if(p.field.op==='distanceTransform'&&!g.lineage.forms.includes('linearRemap')&&['applyPalette','glaze'].includes(p.treatment))return 'distance'
 if(p.treatment==='applyPalette'&&typeof p.alpha==='number'&&p.alpha>=.10&&p.alpha<.40)return 'opacity'
}
export function fitMaterial(g){
 const type=target(g)
 if(!type)return g
 const p=g.images[0],m=g.lineage
 if(type==='opacity'){
  m.paintFit={type,alpha:p.alpha}
  p.alpha=1
 }else{
  const values=field(renderPrograms(g).images[0].field,{...context(900),nativeResolution:true}).slice().sort()
  const lo=values[405],hi=values[values.length-406]
  if(!(hi-lo>1e-5&&hi-lo<.30))return g
  const i=m.forms.lastIndexOf(p.treatment)
  const j=m.edges.indexOf('distanceTransform>field>'+p.treatment)
  if(i<0||j<0)return g
  p.field={op:'linearRemap',a:p.field,inputMin:lo,inputMax:hi,outputMin:.02,outputMax:.98}
  m.forms.splice(i,0,'linearRemap')
  m.edges.splice(j,1,'distanceTransform>a>linearRemap','linearRemap>field>'+p.treatment)
  m.paintFit={type,lo,hi}
 }
 audit(m.forms.map(form=>({form,inputs:{}})))
 validateProgram(g)
 assertDistinctBlends(g)
 return g
}
export function materialStudy(){
 const root='../../dist/atelier/runs/'
 const pages=[1427,1421,1410,1401,1398].flatMap(v=>[0,1,2].map(i=>'best-'+v+'-'+i))
 const runs=[...pages,'best-1421-10','best-1421-11','best-1421-12','best-1410-8','best-1410-10','best-1410-11','best-1410-12','best-1398-8',...Array.from({length:95},(_,i)=>1430-i)]
 const distance=[],opacity=[]
 for(const run of runs)for(let i=0;i<64;i++){
  const id=run+'/'+String(i).padStart(2,'0')
  const g=JSON.parse(fs.readFileSync(root+id+'.json')),kind=target(g)
  if(kind)(kind==='opacity'?opacity:distance).push({id,g})
 }
 const results=[...distance,...opacity].slice(0,64)
 if(results.length<64)throw Error('Insufficient direct paints')
 return results
}
