// Distance to an empty set or to a completely filled mask is constant.
// Check the actual 900px input. Restrict the intervention to a main
// painted field, away from drivers with a different sampling domain.
import fs from 'node:fs'
import {context,field} from '../../dist/fields.js'
import {renderPrograms} from '../../dist/program-format.js'
import {validateProgram} from '../../dist/hybrid-genome.js'
import {assertDistinctBlends} from '../../dist/guided-blends.js'
const descend=new Set(['normalize','fold','ridge','threshold','invert','linearRemap','transform','symmetry','deform','terrace','advect','warp','mix','multiply','add','difference'])
function find(n){
 if(n?.op==='distanceTransform')return n
 if(!descend.has(n?.op))return
 return find(n.a)??find(n.b)
}
function target(g){
 if(g.lineage?.kind!=='keeper-forest'||g.version!==2||g.lineage.experiment||!g.lineage.forms.includes('distanceTransform'))return
 if(g.images[0]?.kind!=='paint')return
 return find(g.images[0].field)
}
export function fitDistance(g){
 const raw=target(g)
 if(!raw)return g
 const source=find(renderPrograms(g).images[0].field)
 if(!source)return g
 const samples=field(source.a,{...context(900),nativeResolution:true})
 let lo=Infinity,hi=-Infinity
 for(const v of samples){if(v<lo)lo=v;if(v>hi)hi=v}
 const from=source.threshold??.5
 if(!(hi>lo)||lo<from&&from<=hi)return g
 const q=samples.slice().sort()[Math.floor(samples.length*(.2+.6*Math.max(0,Math.min(1,from))))]
 const to=q>lo&&q<hi?q:lo+(hi-lo)/2
 if(!(lo<to&&to<=hi))return g
 raw.threshold=to
 g.lineage.distanceFit={from,to,lo,hi}
 validateProgram(g)
 assertDistinctBlends(g)
 return g
}
export function distanceStudy(){
 const root='../../dist/atelier/runs/',list=[]
 const runs=['1427','best-1421-11','best-1421-10','best-1421-12','best-1410-10','best-1410-11','best-1410-12','best-1410-8','best-1398-8',...[1427,1421,1410,1401,1398].flatMap(v=>[0,1,2].map(i=>'best-'+v+'-'+i)),...Array.from({length:91},(_,i)=>1426-i)]
 for(const run of runs)for(let i=0;i<64;i++){
  const id=run+'/'+String(i).padStart(2,'0')
  const g=JSON.parse(fs.readFileSync(root+id+'.json'))
  if(!target(g))continue
  list.push({id,g})
  if(list.length===64)return list
 }
 throw Error('Insufficient distance inputs '+list.length)
}
