// Counterchange. A line changes from light to dark when crossing a division
// of the ground. Both sides and both line colors come from one paint node.
import {rng} from '../../dist/engine.js'
import {hexLch,oklchHex,samplePalette} from '../../dist/continuous-palette.js'
import {compile} from '../typed-grammar/language/compile.mjs'
import {audit} from './forest.mjs'
import {assertDistinctBlends} from '../../dist/guided-blends.js'

function ink(seed){
 const p=samplePalette((seed^0x53a9c271)>>>0).palette
 const z=p.latents,h=z[0],k=h+(z[6]<.5?-1:1)*(.255+.2*z[1])
 const chroma=.065+.079*z[2],drift=(z[7]-.5)*.18
 // The tiny amount of pigment between the two ground values sets the
 // cast of the edge where the division is soft.
 const colors=[
  oklchHex(.17+.23*z[3],chroma,h),
  oklchHex(.68+.23*z[4],chroma*.79,z[8]<.5?k:h+drift),
  oklchHex(.34+.34*z[5],chroma*.65,h+drift),
  oklchHex(.67+.22*z[9],chroma*.92,k),
  oklchHex(.15+.24*z[10],chroma,z[8]<.5?h:k-drift)
 ]
 return {...p,colors,lch:colors.map(hexLch),design:'counterchange'}
}

// Look for two sizable regions. Avoid cutting plateaus in half or making
// a stipple field where the larger region should be.
function division(field,random){
 const values=Float64Array.from(field.layout).sort()
 const target=.21+.55*random()
 const threshold=values[Math.floor(target*values.length)]
 let area=0,cuts=0
 for(let i=0;i<3600;i++){
  const side=field.layout[i]>threshold
  area+=side
  if(i%60&&side!==(field.layout[i-1]>threshold))cuts++
  if(i>=60&&side!==(field.layout[i-60]>threshold))cuts++
 }
 if(area<630||area>2970||cuts>840||Math.abs(area/3600+target-1)>.05)return
 return {amount:threshold,sharpness:(13+random()*51)/field.sd}
}

export function counterchange(seed,broad,seen){
 const r=rng(seed),pick=a=>a[Math.floor(r()*a.length)]
 const palette=ink(seed)
 const shapes=broad.filter(d=>d.broad>.72&&!seen.has(d.id))
 const curves=shapes.filter(d=>d.broad>.89)
 let last
 for(let i=0;i<600;i++){
  const a=pick(shapes),b=pick(curves)
  if(!a||!b||a.id===b.id)continue
  try{
   const nodes=[]
   function add(form,inputs,params,out='field'){
    nodes.push({form,inputs,params})
    return (nodes.length-1)+'.'+out
   }
   function graft(d){
    const start=nodes.length,adjust=x=>x.replace(/^\d+/,n=>Number(n)+start)
    for(const n of d.nodes)add(n.form,Object.fromEntries(Object.entries(n.inputs).map(([key,x])=>[key,adjust(x)])),n.params)
    return adjust(d.port)
   }
   const split=division(a,r)
   if(!split)continue
   const area=add('threshold',{a:graft(a)},split)
   const marks=add('hatching',{field:graft(b)},{
    lineFrequency:Math.min(12,(.55+1.6*r())/b.sd),lineWidth:.26+.48*r(),
    hatchSlope:(r()-.5)*(r()<.4?14:2),lineSharpness:7+13*r(),baseCoverage:0
   },'coverage')
   // Four combinations of two binary signals land on stops 0, 1, 3, 4.
   const field=add('mix',{a:area,b:marks},{amount:.25})
   const color=add('applyPalette',{field},{colors:palette.colors},'color')
   add('art',{color},{seed},'art')
   audit(nodes)
   const g=compile(nodes)
   assertDistinctBlends(g)
   g.colorPalette=palette
   g.lineage={kind:'keeper-forest',seed,experiment:'counterchange',colorDesign:'counterchange',
    parents:[a.id,b.id],signals:[a,b].map(({id,j})=>({id,j})),
    forms:nodes.map(n=>n.form),edges:nodes.flatMap(n=>Object.entries(n.inputs).map(([k,x])=>nodes[parseInt(x)].form+'>'+k+'>'+n.form))}
   seen.add(a.id);seen.add(b.id)
   return g
  }catch(e){last=e}
 }
 throw last??Error('No compatible counterchange donors')
}
