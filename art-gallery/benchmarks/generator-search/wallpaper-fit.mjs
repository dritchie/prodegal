import {transformScalar} from '../../dist/spatial.js'
// Test just the scalar consumed by the material. A wallpaper group
// can restrict a perfectly healthy input to an empty region.
import fs from 'node:fs'
import {renderPrograms} from '../../dist/program-format.js'
import {context,field} from '../../dist/fields.js'
import {validateProgram} from '../../dist/hybrid-genome.js'
import {assertDistinctBlends} from '../../dist/guided-blends.js'
const root='../../dist/atelier/runs/'
function eligible(g){
 const t=g.images?.[0]?.field,m=g.lineage
 return m?.kind==='keeper-forest'&&m.experiment==='routing'&&m.mode==='wallpaper'&&m.label==='before paint'&&
  !m.transport&&g.version===2&&g.images.length===1&&t?.op==='transform'&&t.symmetry?.mode==='wallpaper'
}
export function fitWallpaper(g){
 if(!eligible(g))return g
 const t=g.images[0].field.symmetry,from=t.group
 const occupied=()=>{
  const f=field(renderPrograms(g).images[0].field,{...context(900),nativeResolution:true})
  return f.some(x=>x!==f[0])
 }
 if(occupied())return g
 for(const group of ['p3m1','p4g','p6m']){
  if(group===from)continue
  t.group=group
  if(occupied()){
   g.lineage.wallFit={from,to:group}
   validateProgram(g);assertDistinctBlends(g)
   return g
  }
 }
 t.group=from
 return g
}
export function wallFiles(){
 const refs=[]
 const dirs=['slotsOld',...[0,1,2,8,9,10,12,13,14].map(j=>'best-1464-'+j),...[0,1,2,4,5,6].map(j=>'best-1486-'+j),...Array.from({length:55},(_,i)=>1489-i)]
 for(const d of dirs)for(let i=0;i<64;i++){
  const ref=d+'/'+String(i).padStart(2,'0')
  if(eligible(JSON.parse(fs.readFileSync(root+ref+'.json'))))refs.push(ref)
  if(refs.length===64)return refs
 }
 throw Error('Missing wallpaper references')
}
export function wallBatch(worker){
 return wallFiles().map((ref,i)=>{
  if(fs.existsSync(root+'STOP'))process.exit(2)
  if(i%3===worker)return fitWallpaper(JSON.parse(fs.readFileSync(root+ref+'.json')))
 })
}

// The renderer rejects a Euclidean or spherical polygon pair in a
// hyperbolic transform. Repair parameters only in free generator draws.
export function fitMappings(g){
 const m=g.lineage
 if(m?.kind!=='keeper-forest'||g.version!==2)return g
 if(!m.experiment){
  function visit(n){
   if(!n||typeof n!=='object')return
   const s=n.symmetry
   if(s?.mode==='hyperbolic'){
    const p=Math.round(s.p??5),q=Math.round(s.q??4)
    if(1/p+1/q>=.5){
     let next=q
     while(1/p+1/next>=.5)next++
     s.q=next
     ;(m.polygonFit??=[]).push({p,from:q,to:next})
    }
   }
   for(const value of Object.values(n))visit(value)
  }
  visit(g.images)
  if(m.polygonFit){validateProgram(g);assertDistinctBlends(g)}
  return g
 }
 // A post-paint wallpaper can miss all the relief. Check only the
 // footprint on its input height, allowing for float interpolation.
 const t=g.pipeline?.[0]?.symmetry
 if(m.experiment!=='routing'||m.mode!=='wallpaper'||m.label!=='after paint'||m.transport||
    t?.mode!=='wallpaper'||g.pipeline.length!==1||g.images?.length!==1||!g.images[0].field)return g
 const f=field(renderPrograms(g).images[0].field,{...context(900),nativeResolution:true})
 const varies=x=>x.some(y=>Math.abs(y-x[0])>1e-6)
 if(!varies(f)||varies(transformScalar(f,900,t)))return g
 for(const group of ['p3m1','p4g','p6m']){
  if(group===t.group||!varies(transformScalar(f,900,{...t,group})))continue
  m.postFit={from:t.group,to:group}
  t.group=group
  validateProgram(g);assertDistinctBlends(g)
  break
 }
 return g
}
