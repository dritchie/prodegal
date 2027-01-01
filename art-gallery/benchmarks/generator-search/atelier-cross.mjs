import {availableParts,composeFragments} from '../../dist/gallery/fragments.js'
import {combineStructures} from '../../dist/gallery/hybridize.js'
import {assertDistinctBlends} from '../../dist/guided-blends.js'
import {validateProgram} from '../../dist/hybrid-genome.js'

// Frozen seed recipe reproduces donors without loading any archived graphs.
const plan1216={layouts:['orbit','orbit','fan','delta','tide','rosette','lattice','grain'],
 finishes:['ridge','ridge','ink','ink','relief','cut','plain'],radius:.29,drift:.67,cycles:2.7,scale:1.46}
export const crossSlots=[6,14,8,10,11,15]
export function distinct(a,b){
 function collect(x,s=new Set()){
  if(x&&typeof x==='object'){
   if(x.op)s.add(x.op)
   for(const v of Object.values(x))collect(v,s)
  }
  return s
 }
 const used=collect(a)
 for(const op of collect(b))if(used.has(op))throw Error('Shared hybrid operation '+op)
}
// Four different donors per batch, each tested at both junctions. All
// were rated strong, and none contains cells upstream, even via a reader.
const donors=[17,13,28,3, 5,19,1,14, 12,21,16,9, 25,0,30,27]
export function cross(base,compose,plan,r,revision){
 const seed=base.seed,slot=seed%16
 const chip=slot===6||slot===14,emboss=slot===8||slot===10
 const paired=revision>=1223
 const donorId=paired?donors[((revision-1223)*4+Math.floor((seed-702000)%64/16))%donors.length]:(chip?9:3)+16*(Math.floor(seed/16)%2)
 const donor=compose(702000+donorId,1216,plan1216)
 const ref='1216/'+String(donorId).padStart(2,'0')
 const childSeed=16*Math.floor((seed+3000000)/16)+(emboss?6:2)+(slot===10?8:0)
 const other=chip?base:compose(childSeed,emboss?1214:1216,plan)
 const info={donor:ref,partnerSeed:other.seed,partnerRevision:chip?1219:emboss?1214:1216}
 let g
 if(chip){
  const part=availableParts(donor).find(p=>p.role==='transform')
  const steps=part.recipes.filter(p=>p.kind==='tone').map(p=>JSON.parse(p.code))
  distinct(steps,base.layers[0].field)
  const unit={version:4,role:part.role,key:part.key,source:ref,parts:[part]}
  base.generationTrace={choices:{},features:{}}
  base.lineage={parents:[]}
  g=composeFragments(base,{choices:{reuse:[unit]}})
  delete g.generationTrace
  info.strategy='Transform chip'
 }else if(emboss){
  // A complete shape supplies the relief over an independent Gabor surface.
  distinct(donor.layers,other.layers)
  const a='source-'+donor.seed,b='source-'+other.seed,root='cross-'+seed
  const node={kind:'hybrid',method:'relief',a,b,seed,variant:slot===8?0:2,
   amount:.45+.35*r(),detail:r(),stack:[],reverse:false,mask:{op:'channel',parent:'a',channel:'density'}}
  g={version:3,seed,fieldFormat:'literal-v1',colorPalette:other.colorPalette,graph:{root,nodes:{
   [a]:{kind:'source',genome:donor},[b]:{kind:'source',genome:other},[root]:node}}}
  info.strategy='Emboss'
 }else{
  const field=donor.layers[0].field,cells=other.layers[0].field.a
  distinct(field,cells)
  const mode=slot===11?'carry':'carve'
  g=base
  g.layers[0]={...other.layers[0],colors:[...(paired?other:base).colorPalette.colors],field:combineStructures(field,cells,mode)}
  if(paired)g.colorPalette=other.colorPalette
  g.symmetry=other.symmetry
  info.strategy=slot===11?'Cross-advection':'Carve'
 }
 g.lineage={kind:'atelier-cross',parents:[ref,String(other.seed)],...info}
 assertDistinctBlends(g)
 validateProgram(g)
 return g
}
