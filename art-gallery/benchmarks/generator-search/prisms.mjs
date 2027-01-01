// In saved 095 a fracture drives the coordinates of a banded diamond.
// Test the same break pattern moving whole panes or only the thin ribs.
// One coordinate displacement, never a blend with the original.
import fs from 'node:fs'
import {rng} from '../../dist/engine.js'
import {assertDistinctBlends} from '../../dist/guided-blends.js'
import {compile} from '../typed-grammar/language/compile.mjs'
import {audit} from './forest.mjs'
import {tideColors} from './tides.mjs'
const read=k=>JSON.parse(fs.readFileSync('../../dist/atelier/runs/references/'+k+'.json'))
const bank=read('forest')
const collect=key=>bank.flatMap((g,id)=>g.flatMap(({form,params},j)=>form===key?[{id,j,params}]:[]))
const cracks=collect('fracture'),lamps=collect('relief')
const fields=read('signals').filter(s=>s.sd>.06&&s.broad>.35&&s.nodes.length<=5&&!s.nodes.some(n=>['shapes','warp','fracture','artworkChannel','flame','growth','traceFlow','reaction'].includes(n.form)||n.form.includes('/')))
export function prism(seed,used,whole){
 const r=rng(seed),pick=a=>a[Math.floor(r()*a.length)],free=a=>a.filter(t=>!used.has(t.id))
 const frame=free(cracks),grain=free(fields),lighting=free(lamps)
 const palette=tideColors(seed),channel=whole?'region':'thickness'
 const span=.14+r()*4.4,axis=span/2+r()*(2*Math.PI-span)
 const shape={seed,shape:pick(['diamond','box','diamond','triangle','star','cross','crescent','hexagon']),profile:'bands',bandFrequency:6+16*r(),coordinateScale:.65+.87*r(),starIndentation:.23+.55*r(),phase:6.28*r()}
 const warp={amount:.22+.56*r(),displacementScale:.56,offsetX:.023+.112*r(),offsetY:.023+.131*r(),boundary:'mirror'}
 const fold=pick(['mirrorX','dihedral','dihedral','none','none','mirrorY','mirrorXY','none'])
 const transform={angle:Math.PI*r()}
 if(fold==='dihedral')transform.count=pick([3,4,5,6,7])
 let last
 for(let k=0;k<350;k++){
  const a=pick(frame),b=pick(grain),c=pick(lighting)
  if(!a||!b||!c)break
  const parents=[a.id,b.id,c.id]
  if(new Set(parents).size!==3)continue
  const nodes=[...b.nodes]
  const add=(form,inputs,params={},port='field')=>{
   nodes.push({form,inputs,params})
   return nodes.length-1+'.'+port
  }
  const params={...a.params,seed,channel,crackWidth:.0016+.0038*r(),iterations:100+Math.floor(67*r()),
   initialCracks:5+Math.floor(10*r()),maxTips:70+Math.floor(36*r()),stepLength:.01+.008*r(),
   turnRange:.028+.21*r(),guideInfluence:.1+.63*r(),branchProbability:.016+.025*r(),
   startMinX:.08,startMaxX:.92,startMinY:.08,startMaxY:.92,initialAngleMin:axis-span/2,initialAngleMax:axis+span/2}
  const breaks=add('fracture',{driver:b.port},params)
  const cut=add('warp',{a:add('shapes',{},shape),b:breaks},warp)
  const field=fold==='none'?cut:add('transform/'+fold+'/scalar',{a:cut},transform)
  const color=add('relief',{field},{...c.params,colors:palette.colors,slopeStrength:1.2+2.1*r(),ambient:.28+.18*r(),diffuse:.65+.22*r(),specular:.19+.29*r(),shininess:9+27*r()},'color')
  add('art',{color},{seed},'art')
  try{
   audit(nodes)
   const g=compile(nodes)
   g.images[0].normalBoundary='frame'
   assertDistinctBlends(g)
   g.colorPalette=palette
   g.lineage={kind:'keeper-forest',experiment:'prism',seed,mode:channel,parents,fold,material:'relief',colorDesign:'tides',
    signals:[a,b,c].map(({id,j})=>({id,j})),forms:nodes.map(n=>n.form),
    edges:nodes.flatMap(n=>Object.entries(n.inputs).map(([k,v])=>nodes[parseInt(v)].form+'>'+k+'>'+n.form))}
   for(const id of parents)used.add(id)
   return g
  }catch(e){last=e}
 }
 throw last??Error('No compatible fractured surface')
}
export function prismBatch(whole){
 const used=new Set()
 return Array.from({length:64},(_,i)=>{
  if(i%32===0)used.clear()
  return prism(560000000+i,used,whole)
 })
}
