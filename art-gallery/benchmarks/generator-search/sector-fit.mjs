// A dihedral fold always reads the same wedge. Its angle rotates the
// output. Test the actual brush starts before changing a contour level.
import {context,field,contourCurves} from '../../dist/fields.js'
import {sample} from '../../dist/simulation.js'
import {rng} from '../../dist/legacy-engine.js'
import {transformScalar} from '../../dist/spatial.js'
import {renderPrograms} from '../../dist/program-format.js'
import {validateProgram} from '../../dist/hybrid-genome.js'
import {assertDistinctBlends} from '../../dist/guided-blends.js'
import {audit} from './forest.mjs'

function brush(g){
 const top=g.images?.[0]?.field
 if(g.images?.length!==1||top?.op!=='normalize'||top.a?.op!=='patternChannel'||top.a.channel!=='value')return
 const t=top.a.source,p=t?.field
 if(t?.op==='traceFlow'&&!t.randomBefore?.length&&Number.isInteger(t.strokeCount)&&t.strokeCount>0&&
  p?.op==='transform'&&p.symmetry?.mode==='dihedral'&&p.a?.op==='isocontour'&&p.a.a?.op==='physarum')return t
}

export function pickups(t,ctx={...context(192),nativeResolution:true}){
 const a=field(t.field,ctx),random=rng(t.seed??0)
 let hits=0
 for(let i=0;i<t.strokeCount;i++){
  // Same two draws and coordinate order as rasterPattern at gallery size.
  const x=random()*900,y=random()*900
  if(sample(a,192,x/900*192,y/900*192)>0)hits++
 }
 return hits
}

export function fitSector(g){
 const l=g.lineage
 if(l?.kind!=='keeper-forest'||g.version!==2||l.experiment||l.sectorFit||
  !l.forms?.includes('transform/dihedral/scalar')||!brush(g))return g
 const t=brush(renderPrograms(g))
 if(!t)return g
 const ctx={...context(192),nativeResolution:true},p=t.field
 if(pickups(t,ctx)||!contourCurves(p.a,ctx).length)return g
 const terrain=field(p.a.a,{...ctx,n:128,cache:new Map()})
 const region=transformScalar(terrain,128,p.symmetry).sort()
 const level=region[Math.floor(.68*region.length)]
 if(!(level>region[0]&&level<region.at(-1)))return g
 const next={...t,field:{...p,a:{...p.a,isoLevel:level}}}
 const hits=pickups(next,ctx)
 if(hits<4||hits===t.strokeCount)return g
 const out=structuredClone(g)
 out.lineage.sectorFit={from:p.a.isoLevel,to:level,hits}
 brush(out).field.a.isoLevel=level
 audit(l.forms.map(form=>({form,inputs:{}})))
 validateProgram(out);validateProgram(renderPrograms(out));assertDistinctBlends(out)
 return out
}
