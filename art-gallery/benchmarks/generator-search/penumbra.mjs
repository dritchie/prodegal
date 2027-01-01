// Light follows the measured profile of one original keeper field.
// Another field supplies the local direction. There is a single pen.
import {rng} from '../../dist/engine.js'
import {compile} from '../typed-grammar/language/compile.mjs'
import {audit} from './forest.mjs'
import {paint,keeperChips,combine} from './islets.mjs'
import {validateProgram} from '../../dist/hybrid-genome.js'
import {assertDistinctBlends} from '../../dist/guided-blends.js'
import {renderPrograms} from '../../dist/program-format.js'
const finish=['invert','multiply','mix','linearRemap','directionField','traceFlow','threshold','distanceTransform','applyPalette','relief','composite']
const chips=keeperChips().filter(t=>{
 if(t.nodes.some(n=>n.form.includes('/joukowski/')&&n.params.direction==='inverse'))return false
 try{audit([...t.nodes,...finish.map(form=>({form,inputs:{}}))])}catch{return false}
 return true
})
// Count separated, substantial runs in perpendicular sections. Deep
// indentations, openings and groups pass. A single straight bar cannot.
export function profile(values,portion){
 const sorted=Float32Array.from(values).sort()
 const level=sorted[Math.floor((1-portion)*3600)]
 if(!(level>.021&&level<.968&&sorted[3456]-sorted[144]>.115))return
 const map=Uint8Array.from(values,v=>v>=level)
 const area=map.reduce((x,y)=>x+y,0)/3600
 if(Math.abs(area-portion)>.055)return
 let cuts=0
 const gaps=[]
 for(const [row,col] of [[60,1],[1,60]]){
  let broken=0
  for(let j=0;j<60;j++){
   let width=0,end=-9,split=false
   for(let k=0;k<60;k++){
    const i=row*j+col*k
    if(k&&map[i]!==map[i-col])cuts++
    if(!map[i]){width=0;continue}
    if(++width>=3){
     if(end>=0&&k-end>=6)split=true
     end=k
    }
   }
   if(split)broken++
  }
  gaps.push(broken)
 }
 if(cuts<65||cuts>574)return
 return {area,level,cuts,gaps}
}
export function penumbra(seed,used,lit){
 const random=rng(seed),pick=list=>list[Math.floor(random()*list.length)]
 const available=chips.filter(t=>!used.has(t.id))
 const large=available.filter(t=>t.broad>.455)
 const p={...paint(seed),design:'penumbra'}
 const extent=.17+.31*random(),reach=.007+.033*random(),lean=.15+.41*random()
 for(let step=0;step<2500;step++){
  const b=pick(step<300?large:available),a=pick(available)
  if(!a||!b||a.id===b.id)continue
  const graph=combine(a,b)
  if(!graph)continue
  const cut=profile(b.layout,step<80?extent:[.34,.49,.62,.24][step%4])
  if(!cut||step<135&&Math.max(...cut.gaps)<8)continue
  const {nodes,A,B}=graph
  const add=(form,inputs,params={},port='field')=>{
   nodes.push({form,inputs,params})
   return nodes.length-1+'.'+port
  }
  const edge=add('distanceTransform',{a:B},{threshold:cut.level})
  const light=add('invert',{a:add('threshold',{a:edge},{amount:0,sharpness:1/reach})})
  const steering=add('mix',{a:A,b:light},{amount:lean})
  const flow=add('directionField',{field:steering},{turns:(.108+.18*random())/Math.max(.112,a.sd),amount:.64+.31*random()},'velocity')
  const stroke=add('traceFlow',{field:A,flow},{seed:seed+11,strokeCount:1770+Math.floor(2740*random()),
   steps:51+Math.floor(61*random()),strokeRadius:.62+.51*random(),strokeOpacity:.5+.27*random(),speedScale:.51+.61*random()},'coverage')
  const floor=.065+.147*random()
  const wash=add('linearRemap',{a:light},{inputMin:0,inputMax:1,outputMin:lit?floor:0,outputMax:1})
  const mask=lit?add('multiply',{a:stroke,b:wash}):wash
  const background=add('relief',{field:A},{colors:p.colors,light:Math.PI*2*random(),lightElevation:.57+.67*random(),
   ambient:.52+.18*random(),diffuse:.38+.24*random(),slopeStrength:1.04+1.53*random(),specular:.04+.083*random(),shininess:14+21*random()},'color')
  const foreground=add('applyPalette',{field:lit?light:stroke},{colors:p.inkColors},'color')
  const color=add('composite',{background,foreground,mask},{blend:'normal',opacity:1},'color')
  add('art',{color},{seed},'art')
  audit(nodes)
  const g=compile(nodes)
  g.images[0].normalBoundary='frame'
  g.colorPalette=p
  g.lineage={kind:'keeper-forest',experiment:'penumbra',mode:lit?'lit':'opening',seed,cut,reach,lean,parents:[a.id,b.id],
   signals:[a,b].map(({id,j})=>({id,j})),colorDesign:p.design,material:'relief',forms:nodes.map(n=>n.form),
   edges:nodes.flatMap(n=>Object.entries(n.inputs).map(([k,v])=>nodes[parseInt(v)].form+'>'+k+'>'+n.form))}
  validateProgram(g);validateProgram(renderPrograms(g));assertDistinctBlends(g)
  for(const id of g.lineage.parents)used.add(id)
  return g
 }
 throw Error('No compatible chips for penumbra '+seed)
}
export function penumbraSet(lit){
 const used=new Set()
 return Array.from({length:64},(_,i)=>penumbra(2009000000+i*151,used,lit))
}
