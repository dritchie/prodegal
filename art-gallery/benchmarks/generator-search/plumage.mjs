// Favorite 124 lets converging traces gather into tufts. Move the same
// symmetry across the tracing step. Use one independent atmosphere for
// the ground and the light collected by the traces.
import fs from 'node:fs'
import {rng} from '../../dist/engine.js'
import {hexLch,oklchHex,samplePalette} from '../../dist/continuous-palette.js'
import {validateProgram} from '../../dist/hybrid-genome.js'
import {assertDistinctBlends} from '../../dist/guided-blends.js'
import {compile} from '../typed-grammar/language/compile.mjs'
import {audit} from './forest.mjs'
const read=k=>JSON.parse(fs.readFileSync('../../dist/atelier/runs/references/'+k+'.json'))
const air=read('signals').filter(t=>t.sd>.065&&t.broad>.73&&t.nodes.length<=4&&t.nodes.every(n=>['shapes','cells','ridged','waves','gyroid','julia','difference','multiply','normalize','invert','threshold','gabor','terrace','add','linearRemap','reaction'].includes(n.form)))
const flows=read('forest').flatMap((g,id)=>g.flatMap(({form,params},j)=>form==='fbm'&&params.basis==='perlin'?[{id,j,params}]:[]))

function plumeColors(seed){
 const p=samplePalette((seed^0x2d45a962)>>>0).palette,z=p.latents
 const h=z[0],j=h+(z[6]>.5?1:-1)*(.21+.24*z[7])
 const a=z[11]<.125?.04:.44+.68*z[2],pale=z[5]>.73
 const colors=[],inkColors=[]
 for(let k=0;k<5;k++){
  const t=k/4,base=.141+z[3]*.098+(.101+z[1]*.123)*t
  colors.push(oklchHex(pale?1.048-base:base,(.041+.083*t)*a,h+.055*t))
  inkColors.push(oklchHex(pale?.48-.31*t:.641+.301*t,(.059+.105*(1-t))*a,j+.094*t))
 }
 return {...p,design:'plumage',colors,inkColors,lch:colors.map(hexLch),inkLch:inkColors.map(hexLch),ground:colors[0],groundLch:hexLch(colors[0])}
}
export function plumage(seed,used,early,framed=false,reflect=false,donors=null){
 const r=rng(seed),pick=l=>l[Math.floor(l.length*r())]
 const p=plumeColors(seed)
 let style=pick(['dihedral','dihedral','rotate','mirrorXY','mirrorXY','mirrorX'])
 const map={angle:pick([0,0,Math.PI/4])}
 if(!style.startsWith('mirror'))map.count=pick([2,2,3,4,4,6])
 // A rotational copy meets unrelated marks at its cut. Reflect the
 // sector there instead. Keep the visible field in the sampled disk.
 if(framed==='seams')framed=style==='rotate'
 if(framed&&style==='rotate')style='dihedral'
 // In the targeted comparison, include the two original reports.
 const match=(pool,k)=>pick(pool.filter(g=>donors?g.id===donors[k].id&&g.j===donors[k].j:!used.has(g.id)))
 const b=match(air,1),a=match(flows.filter(g=>g.id!==b.id),0)
 const turn=reflect===true&&!early&&!framed&&style.startsWith('mirror')?map.angle:0
 if(turn)map.angle=0
 const nodes=[...b.nodes]
 function add(form,inputs,params={},port='field'){
  nodes.push({form,inputs,params})
  return nodes.length-1+'.'+port
 }
 const guide=add('fbm',{},{...a.params,frequency:1.34+2.88*r(),octaves:pick([2,3,4]),lacunarity:1.84+.44*r(),persistence:.27+.235*r()})
 const sym=x=>add('transform/'+style+'/scalar',{a:x},map)
 const path=early?sym(guide):guide
 const flow=add('gradient',{field:path},{amount:.51+.43*r()},'velocity')
 const opts={seed,strokeCount:Math.floor(975+3100*r()),steps:Math.floor(56+62*r()),strokeOpacity:.28+.36*r(),strokeRadius:.59+.5*r(),speedScale:.48+.69*r()}
 const trace=add('traceFlow',{field:path,flow},opts,'coverage')
 let mask=early?trace:sym(trace)
 // The scalar reflection clamps outside its source square. Factor the
 // rotation out as a rigid map so the exterior can reflect back in.
 if(turn)mask=add('deform/twist',{a:mask},{amount:turn/8,reverse:true,falloff:0,boundary:'mirror'})
 if(framed){
  const q=rng(seed^0xf92865)
  const fits=map.angle===0&&(style.startsWith('mirror')||[2,4].includes(map.count))
  const falloff=.85*q(),amount=(fits?.027:.229)*Math.exp(falloff/2)+.126*q()
  mask=add('deform/pinch',{a:mask},{amount,reverse:true,falloff,cx:0,cy:0,boundary:'clamp'})
 }
 const background=add('applyPalette',{field:b.port},{colors:p.colors},'color')
 const foreground=add('glaze',{field:b.port},{colors:p.inkColors,baseAbsorption:.13,concentrationScale:.76},'color')
 const color=add('composite',{foreground,background,mask},{opacity:.72+.28*r(),blend:'normal'},'color')
 add('art',{color},{seed},'art')
 audit(nodes)
 const g=compile(nodes)
 const t=early?g.images[2].mask:framed||turn?g.images[2].mask.a.a:g.images[2].mask.a
 const direct=reflect==='direct'&&!early&&!framed&&style.startsWith('mirror')&&map.angle>0
 if(direct)g.images[2].mask.symmetry.scalarBoundary='mirror'
 t.source.flow.flowBoundary='frame'
 validateProgram(g)
 assertDistinctBlends(g)
 g.colorPalette=p
 g.lineage={kind:'keeper-forest',experiment:'plumage',seed,mode:direct?'direct':turn?'reflected':framed?'inside':early?'field':'strokes',parents:[a.id,b.id],style,colorDesign:'plumage',
  signals:[a,b].map(({id,j})=>({id,j})),forms:nodes.map(n=>n.form),
  edges:nodes.flatMap(n=>Object.entries(n.inputs).map(([k,x])=>nodes[parseInt(x)].form+'>'+k+'>'+n.form))}
 for(const id of g.lineage.parents)used.add(id)
 return g
}
export function featherSet(early,framed=false){
 const used=new Set()
 return Array.from({length:64},(_,i)=>{
  if(i%16===0)used.clear()
  return plumage(735000000+i,used,early,framed)
 })
}

export function mirrorSet(reflect){
 const used=new Set()
 let seed=746000000
 return Array.from({length:64},(_,i)=>{
  if(i%16===0)used.clear()
  if(i<2){
   const {lineage}=JSON.parse(fs.readFileSync('../../dist/atelier/runs/best-1507-'+['0/50','2/07'][i]+'.json'))
   return plumage(lineage.seed,used,false,'seams',reflect,lineage.signals)
  }
  // Condition on the map only. The first two draws choose its axes and angle.
  for(;;){
   const r=rng(++seed)
   if(r()>=.5&&r()>=2/3)break
  }
  return plumage(seed,used,false,'seams',reflect)
 })
}
