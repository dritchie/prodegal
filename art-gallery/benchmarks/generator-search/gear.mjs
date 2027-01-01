// Dark Gears uses a few sources repeatedly. Build a clean two-parent
// shade hybrid, moving a single symmetry step across its junction.
import fs from 'node:fs'
import {rng} from '../../dist/engine.js'
import {samplePalette,oklchHex,hexLch} from '../../dist/continuous-palette.js'
import {assertDistinctBlends} from '../../dist/guided-blends.js'
import {validateProgram} from '../../dist/hybrid-genome.js'
import {compile} from '../typed-grammar/language/compile.mjs'
import {audit} from './forest.mjs'
const bank=JSON.parse(fs.readFileSync('../../dist/atelier/runs/references/forest.json'))
const pool={waves:[],gyroid:[],cells:[],ridged:[],fbm:[],fluid:[],'post/transform/dihedral':[],'hybrid/shade':[]}
for(const [id,g] of bank.entries())for(const [j,n] of g.entries()){
 if(!Object.hasOwn(pool,n.form))continue
 if(n.form==='post/transform/dihedral'){
  if(n.params.count<3||n.params.count>10)continue
 }else if(n.form!=='hybrid/shade'&&Object.keys(n.inputs).length)continue
 pool[n.form].push({id,j})
}
function metal(seed){
 const p=samplePalette((seed^0x76541e)>>>0).palette,z=p.latents
 const arc=(z[2]>.5?1:-1)*(.193+.26*z[3]),chroma=z[8]<.13?.17:.69+.55*z[4]
 const ramp=(light,c,h)=>light.map((l,i)=>oklchHex(l+.067*(z[0]-.5),c[i]*chroma,z[1]+arc*h[i]))
 const colors=ramp([.261,.532,.731,.802,.945],[.096,.137,.092,.129,.058],[-.092,.055,.714,1.096,1.212])
 const inkColors=ramp([.061,.16,.405,.813,.987],[.016,.044,.079,.067,.012],[.121,.142,.437,1,1.27])
 return {...p,design:'gear',colors,inkColors,lch:colors.map(hexLch),inkLch:inkColors.map(hexLch),ground:inkColors[0],groundLch:hexLch(inkColors[0])}
}
export function gear(seed,used,mode){
 if(!['whole','light'].includes(mode))throw Error('Unknown shade experiment')
 const r=rng(seed),nodes=[],parents=[],signals=[],p=metal(seed)
 function source(form){
  const free=pool[form].filter(s=>!used.has(s.id)&&!parents.includes(s.id))
  const s=free[Math.floor(r()*free.length)]
  if(!s)throw Error('No fresh '+form+' donor')
  parents.push(s.id);signals.push(s)
  return bank[s.id][s.j].params
 }
 function add(form,inputs={},params={},port='field'){
  nodes.push({form,inputs,params})
  return nodes.length-1+'.'+port
 }
 const {angle,count}=source('post/transform/dihedral'),join=source('hybrid/shade')
 const repeat=base=>add('post/transform/dihedral',{base},{angle,count,variation:'none'},'art')
 // Launch an uneven contour from a soft radial falloff. One sector of
 // the original relief determines the lights on the complete rosette.
 const type=['waves','gyroid','cells'][Math.floor(3*r())],motif=add(type,{},source(type))
 const core=add('shapes',{},{shape:'circle',profile:'soft',seed,x:.5,y:.5,radius:.147+.237*r(),strength:1,softness:.127+.263*r()})
 const edge=.13+.15*r()
 const cut=add('linearRemap',{a:motif},{inputMin:0,inputMax:1,outputMin:edge,outputMax:1-edge})
 const gap=add('difference',{a:core,b:cut})
 const wheel=add('invert',{a:add('threshold',{a:gap},{amount:.18+.178*r(),sharpness:7+19*r()})})
 const color=add('relief',{field:wheel},{colors:p.inkColors,light:r(),lightElevation:.57+.17*r(),slopeStrength:4+3*r(),ambient:.45,diffuse:.65,specular:.27,shininess:24},'color')
 const lantern=add('art',{color},{seed},'art')
 const a=mode==='light'?repeat(lantern):lantern
 // The grain and the current belong to the second picture alone.
 const grain=r()<.5?'ridged':'fbm',noise=source(grain),wind=source('fluid')
 const paper=add(grain,{},{...noise,frequency:2.1+3.68*r(),octaves:5})
 const flow=add('fluid',{},{...wind,iterations:Math.min(wind.iterations,44)},'velocity')
 const pigment=add('normalize',{a:add('advect',{a:paper,flow},{steps:4+Math.floor(9*r()),stepSize:.38+.65*r()})})
 const b=add('art',{color:add('applyPalette',{field:pigment},{colors:p.colors},'color')},{seed:seed+1},'art')
 const mask=add('constant',{},{value:1})
 const shade=Object.fromEntries(Object.entries(join).filter(([k])=>!k.includes('.')||k.startsWith('shade.')))
 const root=add('hybrid/shade',{a,b,mask},{...shade,stack:[],seed:seed+2,reverse:false,materialChannel:'luminance',
  amount:.58+.36*r(),'shade.geometryWeight':.88+.12*r(),'shade.ambient':.113+.14*r(),'shade.diffuse':.91+.34*r(),
  'shade.shadingExponent':.72+1.07*r()},'art')
 if(mode==='whole')repeat(root)
 audit(nodes)
 const g=compile(nodes)
 g.graph.nodes.a.genome.images[0].normalBoundary='frame'
 validateProgram(g)
 assertDistinctBlends(g)
 g.colorPalette=p
 g.lineage={kind:'keeper-forest',experiment:'gear',seed,mode,parents,signals,type,grain,count,material:'shade',colorDesign:'gear',
  forms:nodes.map(n=>n.form),edges:nodes.flatMap(n=>Object.entries(n.inputs).map(([k,x])=>nodes[parseInt(x)].form+'>'+k+'>'+n.form))}
 parents.forEach(id=>used.add(id))
 return g
}
export function gearSet(mode){
 const used=new Set()
 return Array.from({length:64},(_,i)=>gear(972000000+4*i,used,mode))
}
