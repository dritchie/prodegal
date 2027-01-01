// Repetition determines where the paths begin. All paths then grow
// together in screen coordinates. Only the starting curves are mirrored.
import fs from 'node:fs'
import {rng} from '../../dist/engine.js'
import {samplePalette,oklchHex,hexLch} from '../../dist/continuous-palette.js'
import {assertDistinctBlends} from '../../dist/guided-blends.js'
import {validateProgram} from '../../dist/hybrid-genome.js'
import {compile} from '../typed-grammar/language/compile.mjs'
import {audit} from './forest.mjs'
const bank=JSON.parse(fs.readFileSync('../../dist/atelier/runs/references/forest.json'))
const pool={growth:[],map:[],waves:[],gyroid:[],fbm:[],cells:[],ridged:[]}
for(const [id,g] of bank.entries())for(const [j,n] of g.entries()){
 if(['post/transform/dihedral','transform/dihedral/scalar','symmetry/dihedral/scalar'].includes(n.form)){
  if(n.params.count>=3&&n.params.count<=9)pool.map.push({id,j})
 }else if(Object.hasOwn(pool,n.form)&&(n.form==='growth'||!Object.keys(n.inputs).length))pool[n.form].push({id,j})
}
function colors(seed){
 const p=samplePalette((seed^0x5b047cc1)>>>0).palette,z=p.latents
 const arc=(z[7]>.5?1:-1)*(.232+.21*z[2]),h=z[0],strength=z[10]<.12?.19:.69+.49*z[8]
 const pale=z[1]<.24
 const colors=(pale?[.956,.785,.557,.226,.437]:[.083,.293,.454,.809,.932]).map((l,i)=>
  oklchHex(l+.06*(z[9]-.5),strength*(pale?[.038,.095,.153,.082,.129]:[.034,.105,.154,.137,.064])[i],h+arc*[-.044,.055,.904,1.034,1.18][i]))
 return {...p,colors,design:'whorl',pale,ground:colors[0],groundLch:hexLch(colors[0]),lch:colors.map(hexLch)}
}
const types=['waves','cells','gyroid','ridged','fbm']
// Keep one in three irregular fields. Use an independent stream so the
// new source never shifts the geometry, palette, or growth settings.
export function periodicSource(seed){
 const r=rng(seed)
 r();r() // first two draws select the map and growth donors
 const original=types[Math.floor(r()*types.length)]
 if(['waves','gyroid'].includes(original))return
 const u=rng(seed^0x1248f0aa)()
 if(u<1/3)return
 return u<.75?'gyroid':'waves'
}
export function whorl(seed,used,local,studyField){
 const nodes=[],signals=[],parents=[],r=rng(seed),pick=xs=>xs[Math.floor(r()*xs.length)]
 const donor=k=>{
  const s=pick(pool[k].filter(t=>!used.has(t.id)&&!parents.includes(t.id)))
  if(!s)throw Error('Exhausted '+k)
  signals.push(s);parents.push(s.id)
  return bank[s.id][s.j].params
 }
 function add(form,inputs={},params={},out='field'){
  nodes.push({form,inputs,params})
  return nodes.length-1+'.'+out
 }
 const {angle,count}=donor('map'),rule=donor('growth')
 const drawn=pick(types),type=studyField??drawn
 if(!types.includes(type))throw Error('Unknown growth field')
 const driver=donor(type)
 const palette=colors(seed),reach=.137+.219*r(),sector=Math.PI/count
 // A varying amount of overlap across the two mirror axes joins some
 // seeds while leaving others separate. Keep the mapped circles in bounds.
 const axis=sector*(.067+.86*r())
 const radius=Math.min(.464-reach,.025+reach*Math.sin(sector)*(.273+.88*r()))
 const spot=add('shapes',{},{shape:'circle',profile:'soft',seed,x:.5+reach*Math.cos(axis),y:.5+reach*Math.sin(axis),radius,softness:.012,strength:1})
 const cluster=add('transform/dihedral/scalar',{a:spot},{angle,count})
 const depth=r()<.4?0:.013+.091*r(),turn=2*Math.PI*r()
 const twist=add('deform/twist',{a:cluster},{amount:.049+.44*r(),reverse:r()<.5,cx:depth*Math.cos(turn),cy:depth*Math.sin(turn),falloff:2.7+5*r(),boundary:'clamp'})
 const contour=add('isocontour',{a:twist},{isoLevel:.5})
 const ground=add('normalize',{a:add(type,{},driver)})
 const drift=2*Math.PI*r(),rotation=.51+1.23*r()
 const force=local?{flow:add('directionField',{field:ground},{turns:rotation,amount:1},'velocity')}:{}
 const interval=3+Math.floor(r()*6),steps=6+Math.floor(6*r())
 const spacing=.0075+.006*r()
 const thread=add('growth',{initialContours:contour,driver:ground,...force},{...rule,seed,channel:'age',
   iterations:interval*steps+1,historyInterval:interval,retainHistory:true,maxCurvePoints:364,
   subdivisionSpacing:spacing,neighborSpacing:spacing*.84,repulsionRadius:.012+.005*r(),repulsionStrength:.058+.071*r(),
   guideInfluence:.001+.007*r(),springStrength:.19+.14*r(),flowInfluence:(.058+.139*r())/(interval*steps),
   growthVelocity:[Math.cos(drift),Math.sin(drift)],strokeWidth:.0019+.0028*r()})
 const plate=add('mix',{a:ground,b:thread},{amount:.727+.159*r()})
 const pigment=add('applyPalette',{field:plate},{colors:palette.colors},'color')
 const base=add('art',{color:pigment},{seed},'art')
 add('post/soften',{base},{blurRadius:1/900,secondaryRadius:1.4/900,blendAmount:.72},'art')
 audit(nodes)
 const g=compile(nodes)
 assertDistinctBlends(g)
 validateProgram(g)
 g.colorPalette=palette
 g.lineage={kind:'keeper-forest',experiment:'whorl',seed,parents,signals,type,count,depth,mode:local?'local':'steady',
  material:'applyPalette',colorDesign:'whorl',forms:nodes.map(n=>n.form),edges:nodes.flatMap(n=>Object.entries(n.inputs).map(([k,x])=>nodes[parseInt(x)].form+'>'+k+'>'+n.form))}
 parents.forEach(id=>used.add(id))
 return g
}
export function whorlSet(local){
 const used=new Set([1705,270])
 return Array.from({length:64},(_,i)=>whorl(973000000+i,used,local))
}
