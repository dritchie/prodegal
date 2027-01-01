// A matched study of a recurrent keeper edge, boundary cells into relief.
// Keep the lighting parameters together, vary what the second donor controls.
import fs from 'node:fs'
import {rng} from '../../dist/engine.js'
import {samplePalette} from '../../dist/continuous-palette.js'
import {compile} from '../typed-grammar/language/compile.mjs'
import {audit} from './forest.mjs'
import {assertDistinctBlends} from '../../dist/guided-blends.js'
const read=k=>JSON.parse(fs.readFileSync('../../dist/atelier/runs/references/'+k+'.json'))
const bank=read('forest'),signals=read('signals')
const donors=[]
for(const [id,graph] of bank.entries())for(const [i,n] of graph.entries()){
 if(n.form!=='relief'||n.inputs.field.startsWith('@'))continue
 const cell=graph[parseInt(n.inputs.field)]
 if(cell.form==='cells'&&cell.params.distanceMode==='boundaries')donors.push({id,i,cell,relief:n})
}
const fields=read('layouts').map(({id,j,layout})=>({...signals.find(n=>n.id===id&&n.j===j),layout}))
 .filter(d=>d.broad>.78&&d.sd>.025)
export function facet(seed,used,route){
 const r=rng(seed),pick=a=>a[Math.floor(r()*a.length)]
 const pal=samplePalette((seed^0x53a9c271)>>>0).palette
 const choices=donors.filter(d=>!used.has(d.id))
 const candidates=fields.filter(d=>!used.has(d.id))
 let last
 for(let attempt=0;attempt<700;attempt++){
  const parent=pick(choices),gate=pick(candidates)
  if(!gate||!parent||parent.id===gate.id)continue
  const shape=pick(['window','window','ribbon','slope'])
  const sites=Math.max(6,Math.min(95,Math.round(parent.cell.params.siteCount*(.33+1.02*r()))))
  const cells={...parent.cell.params,siteCount:sites,seed:Math.floor(r()*2147483647)}
  const {palette,colors,...light}=parent.relief.params
  const params={...light,light:r()}
  const sorted=Float64Array.from(gate.layout).sort()
  const fraction=Math.min(.68,Math.max(.12,(5+12*r())/sites))
  const level=sorted[Math.floor((1-fraction)*sorted.length)]
  const range=sorted[3420]-sorted[180]
  if(range<.035||Math.abs(sorted.filter(x=>x>level).length/3600-fraction)>.10)continue
  const sharpness=(shape==='slope'?3+r()*3:shape==='ribbon'?9+r()*13:16+r()*31)/range
  const floor=.13+.30*r()
  const paintColors=r()<.23?[...pal.colors].reverse():pal.colors
  function variant(mode){
   const nodes=[]
   const op=(form,inputs,params={},out='field')=>{
    nodes.push({form,inputs,params})
    return (nodes.length-1)+'.'+out
   }
   let aperture
   if(mode!=='plain'){
    nodes.push(...gate.nodes)
    aperture=op('threshold',{a:gate.port},{amount:level,sharpness})
    if(shape==='ribbon')aperture=op('ridge',{a:aperture})
   }
   const height=op('cells',{},cells)
   let color
   if(mode==='light'){
    // One aperture supplies pigment and attenuates directional illumination.
    const base=op('applyPalette',{field:aperture},{colors:paintColors},'color')
    color=op('stage/relief',{base,field:height,mask:aperture},{...params,amount:1},'color')
   }else{
    let surface=height
    if(mode==='body'){
     const ramp=op('linearRemap',{a:height},{inputMin:0,inputMax:1,outputMin:floor,outputMax:1})
     surface=op('multiply',{a:ramp,b:aperture})
    }
    color=op('relief',{field:surface},{...params,colors:paintColors},'color')
   }
   op('art',{color},{seed},'art')
   audit(nodes)
   const g=compile(nodes)
   assertDistinctBlends(g)
   g.colorPalette=pal
   g.lineage={kind:'keeper-forest',experiment:'facets',seed,mode,shape,sites,fraction,
    parents:mode==='plain'?[parent.id]:[parent.id,gate.id],
    signals:[{id:parent.id,j:parent.i},...(mode==='plain'?[]:[{id:gate.id,j:gate.j}])],
    forms:nodes.map(n=>n.form),edges:nodes.flatMap(n=>Object.entries(n.inputs).map(([k,x])=>nodes[parseInt(x)].form+'>'+k+'>'+n.form))}
   return g
  }
  try{
   const body=variant('body'),lighted=variant('light'),plain=variant('plain')
   used.add(parent.id);used.add(gate.id)
   return route==='body'?body:route==='light'?lighted:route==='plain'?plain:{body,light:lighted,plain}
  }catch(e){last=e}
 }
 throw last??Error('No disjoint facet donors')
}

export function facetStudy(){
 const used=new Set()
 return Array.from({length:64},(_,i)=>{
  if(i%16===0)used.clear()
  return facet(71250100+i,used)
 })
}
