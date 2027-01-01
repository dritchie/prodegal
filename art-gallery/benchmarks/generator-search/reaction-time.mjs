// Check what is read by the paint or by moving marks. In traceFlow the
// coverage channel ignores this input. Never retime it for that use.
import fs from 'node:fs'
import {field,context} from '../../dist/fields.js'
import {renderPrograms} from '../../dist/program-format.js'
import {validateProgram} from '../../dist/hybrid-genome.js'
import {assertDistinctBlends} from '../../dist/guided-blends.js'
function input(g,control=false){
 const m=g.lineage
 if(g.version!==2||g.images?.length!==1||m?.kind!=='keeper-forest'||m.experiment||!m.forms.includes('reaction'))return
 const p=g.images[0]
 if(p.kind!=='paint'||p.mask||p.pipeline?.length||g.pipeline?.length)return
 return inspect(p.field,control)
}
function inspect(node,control){
 let f=node
 if(f.op==='normalize')f=f.a
 const trace=f.op==='patternChannel'&&f.source?.op==='traceFlow'
 if(trace&&f.channel!=='value'&&!control)return
 if(trace&&f.channel==='coverage')return {kind:'coverage'}
 const target=trace?f.source.field:f
 let raw=target
 while(['symmetry','transform','advect','deform'].includes(raw.op))raw=raw.a
 if(raw.op!=='reaction'||!Number.isInteger(raw.iterations))return
 return {raw,target,kind:trace?f.channel:'direct'}
}
function support(source){
 const ctx={...context(source.kind==='value'?192:900),nativeResolution:true}
 function active(n){
  const data=field(n,ctx)
  let count=0
  for(const v of data)if(v>.18)count++
  return count/data.length
 }
 return [active(source.raw),active(source.target)]
}
export function fitTime(g){
 const path=input(g)
 if(!path||g.lineage.timeFit)return g
 const src=inspect(renderPrograms(g).images[0].field)
 if(!src)return g
 const from=src.raw.iterations
 const before=support(src)
 // Keep sparse intentional crops of active fields. Only intervene if the
 // source itself is nearly exhausted and very little reaches the paint.
 if(before[0]>=.025||before[1]>=.012)return g
 for(let to=Math.floor(from/2);to>=24;to=Math.floor(to/2)){
  src.raw.iterations=to
  const after=support(src)
  if(Math.min(...after)<.045)continue
  path.raw.iterations=to
  g.lineage.timeFit={from,to,before,after,kind:src.kind}
  validateProgram(g)
  assertDistinctBlends(g)
  return g
 }
 path.raw.iterations=from
 return g
}
export function timeStudy(){
 const root='../../dist/atelier/runs/',trace=[],direct=[],controls=[],seen=new Set()
 const runs=['best-1434-1',...[1434,1427,1421,1419,1410,1401,1398].flatMap(v=>[0,1,2].map(i=>'best-'+v+'-'+i)),...[16,17,18,10,11,12].map(i=>'best-1421-'+i),...Array.from({length:108},(_,i)=>1438-i)]
 for(const key of new Set(runs))for(let i=0;i<64;i++){
  const id=key+'/'+String(i).padStart(2,'0')
  const g=JSON.parse(fs.readFileSync(root+id+'.json')),q=input(g,true)
  if(!q||seen.has(g.lineage.seed))continue
  seen.add(g.lineage.seed)
  const group=q.kind==='coverage'?controls:q.kind==='value'?trace:direct
  group.push({id,g})
 }
 const samples=trace.concat(direct).slice(0,48).concat(controls.slice(0,16))
 if(samples.length!==64)throw Error('Insufficient matched inputs '+[trace.length,direct.length,controls.length])
 return samples
}
