// Grow the same motif on either side of its inherited spatial mapping.
// A single field changes local activity and the eventual value of the ink.
import fs from 'node:fs'
import {rng} from '../../dist/engine.js'
import {samplePalette,oklchHex,hexLch} from '../../dist/continuous-palette.js'
import {assertDistinctBlends} from '../../dist/guided-blends.js'
import {validateProgram} from '../../dist/hybrid-genome.js'
import {compile} from '../typed-grammar/language/compile.mjs'
import {audit} from './forest.mjs'
const bank=JSON.parse(fs.readFileSync('../../dist/atelier/runs/references/forest.json'))
const motifs=[],medium=[],sources=[]
for(const [id,g] of bank.entries())for(const [j,t] of g.entries()){
 if(['waves','fbm','gyroid','ridged','cells'].includes(t.form)&&!Object.keys(t.inputs).length)
  sources.push({id,j,prev:j,channel:'field',type:'kelvin'})
 if(t.form==='reaction'&&!Object.keys(t.inputs).length)medium.push({id,j})
 const [,type,port]=t.form.split('/')
 if(port!=='scalar'||!['mirrorX','mirrorY','mirrorXY','dihedral','rotate','glide','brick','wallpaper','logPolar','kelvin'].includes(type))continue
 const prev=parseInt(t.inputs.a),leaf=g[prev]
 if(!leaf||Object.keys(leaf.inputs).length||!['gyroid','waves','ridged','fbm','cells','fluid'].includes(leaf.form))continue
 motifs.push({id,j,prev,type,channel:t.inputs.a.split('.')[1]})
}
function palette(seed){
 const p=samplePalette((seed^0x34e16bad)>>>0).palette,z=p.latents
 const h=z[6],arc=(z[0]>.5?-1:1)*(.241+.202*z[2]),t=z[8]<.085?.14:.69+.44*z[1]
 const pale=z[7]<.38,colors=[],inkColors=[]
 for(let i=0;i<5;i++){
  colors.push(oklchHex((pale?[.938,.762,.814,.447,.28]:[.122,.266,.229,.494,.814])[i]+.068*(z[3]-.5),
   t*[.04,.102,.132,.133,.109][i],h+arc*[-.13,.01,.27,.96,1.19][i]))
  inkColors.push(oklchHex((pale?[.52,.44,.24,.195,.45]:[.21,.43,.69,.884,.958])[i],t*[.066,.152,.131,.088,.054][i],h+arc*[.95,1.15,1.34,.15,.29][i]))
 }
 return {...p,design:'garden',colors,inkColors,pale,lch:colors.map(hexLch),inkLch:inkColors.map(hexLch),ground:colors[0],groundLch:hexLch(colors[0])}
}
export function garden(seed,used,mode,lens=false){
 const r=rng(seed),parents=[],signals=[],nodes=[],pick=l=>l[Math.floor(r()*l.length)]
 function source(list){
  const s=pick(list.filter(m=>!used.has(m.id)&&!parents.includes(m.id)))
  if(!s)throw Error('No unused source')
  parents.push(s.id);signals.push(s)
  return bank[s.id][s.j]
 }
 function add(form,inputs={},params={},port='field'){
  nodes.push({form,inputs,params})
  return nodes.length-1+'.'+port
 }
 const p=palette(seed),sample=source(lens?sources:motifs),material=source(medium)
 const map=lens?{form:'transform/kelvin/scalar',params:{cx:(r()-.5)*.47,cy:(r()-.5)*.47,
  radius:.153+.185*r(),zoom:1.07+.33*r(),boundary:'mirror'}}:sample
 const {id,prev,type,channel}=signals[0],leaf=bank[id][prev],settings={...map.params}
 if(['glide','brick'].includes(type)){
  settings.count=2+Math.floor(r()*2);settings.rows=2+Math.floor(r()*2)
 }
 if(type==='wallpaper')settings.frequency=.82+1.32*r()
 if(['rotate','dihedral'].includes(type))settings.count=2+Math.floor(r()*4)
 const tile=a=>add(map.form,{a},settings)
 const q={...leaf.params}
 if(q.frequency)q.frequency*=.52
 const shape=pick(['circle','spots','band','band'])
 const light=add('shapes',{},{shape,profile:'soft',x:.27+.46*r(),y:.27+.46*r(),radius:.14+.19*r(),angle:Math.PI*r(),softness:.045+.088*r(),strength:.52+.32*r(),seed})
 const start=add(leaf.form,{},q,channel)
 const sourceField=mode==='local'?tile(start):start
 const dose=add('threshold',{a:sourceField},{amount:.34+.27*r(),sharpness:8+14*r()})
 const growth=add('reaction',{seedField:dose,feedField:light},{...material.params,spotCount:0,iterations:Math.floor(74+180*r()),seedBase:.012,seedStrength:.32,
  seedDepletion:1.46,feedRate:.028+.011*r(),killRate:.054+.006*r(),diffusionA:1,diffusionB:.5,feedInfluence:.027+.024*r()})
 const mass=mode==='local'?growth:tile(growth)
 const height=add('normalize',{a:add('multiply',{a:mass,b:light})})
 const lines=add('contourBands',{field:height},{lineFrequency:3.52+5.4*r(),lineSharpness:8+9*r(),lineWidth:.092+.105*r()},'coverage')
 const background=add('relief',{field:height},{colors:p.colors,light:r(),lightElevation:.67+.21*r(),slopeStrength:2.31+4.2*r(),
  ambient:.62,diffuse:.51,specular:.105+.23*r(),shininess:14+20*r()},'color')
 const foreground=add('applyPalette',{field:mass},{colors:p.inkColors},'color')
 const color=add('composite',{foreground,background,mask:lines},{blend:'normal',opacity:.48+.46*r()},'color')
 const base=add('art',{color},{seed},'art')
 add('post/soften',{base},{blurRadius:1.36/900,secondaryRadius:1.15/900,blendAmount:.75},'art')
 audit(nodes)
 const g=compile(nodes)
 g.images[0].normalBoundary='frame'
 validateProgram(g);assertDistinctBlends(g)
 g.colorPalette=p
 g.lineage={kind:'keeper-forest',experiment:lens?'lens':'garden',mode,seed,parents,signals,type,grain:leaf.form,shape,material:'relief',colorDesign:'garden',
  forms:nodes.map(n=>n.form),edges:nodes.flatMap(n=>Object.entries(n.inputs).map(([k,x])=>nodes[parseInt(x)].form+'>'+k+'>'+n.form))}
 parents.forEach(id=>used.add(id))
 return g
}
export function gardenSet(mode){
 const used=new Set()
 return Array.from({length:64},(_,i)=>garden(938000000+i,used,mode))
}

export function lensSet(mode){
 // Withhold every donor used on either side of the original garden comparison.
 const used=new Set(gardenSet('copy').flatMap(g=>g.lineage.parents))
 return Array.from({length:64},(_,i)=>garden(941000000+i,used,mode,true))
}

