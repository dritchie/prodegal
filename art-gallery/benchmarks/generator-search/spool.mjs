// The three contiguous nodes 6→7→8 in keeper 1949 are the model:
// mark up a shape before circle inversion, or print after inversion.
// No trace of the unmapped input is sent around the transform.
import fs from 'node:fs'
import {rng} from '../../dist/engine.js'
import {samplePalette,oklchHex,hexLch} from '../../dist/continuous-palette.js'
import {validateProgram} from '../../dist/hybrid-genome.js'
import {assertDistinctBlends} from '../../dist/guided-blends.js'
import {compile} from '../typed-grammar/language/compile.mjs'
import {audit} from './forest.mjs'
const bank=JSON.parse(fs.readFileSync('../../dist/atelier/runs/references/forest.json'))
const pool={kelvin:[],shapes:[],hatching:[],waves:[],gyroid:[],fbm:[]}
for(const [id,g] of bank.entries())for(const [j,n] of g.entries()){
 const form=n.form.split('/').includes('kelvin')?'kelvin':n.form
 if(!Object.hasOwn(pool,form)||id===1949)continue
 if(form==='shapes'&&!['outline','fill'].includes(n.params.profile))continue
 if(['waves','gyroid','fbm'].includes(form)&&Object.keys(n.inputs).length)continue
 pool[form].push({id,j})
}
function inks(seed){
 const p=samplePalette((seed^0x46b3f9ac)>>>0).palette,z=p.latents
 const arc=(z[2]>.5?1:-1)*(.22+.225*z[1]),strength=z[11]<.1?.115:.67+.54*z[4]
 const light=z[6]>.66
 const colors=[],inkColors=[]
 for(let i=0;i<5;i++){
  const l=[.085,.17,.237,.327,.445][i]+.055*z[8]
  colors.push(oklchHex(light?1.059-l:l,strength*[.03,.05,.067,.109,.128][i],z[0]+arc*[-.32,-.1,0,.06,.3][i]))
  const m=[.42,.65,.82,.93,.72][i]
  inkColors.push(oklchHex(light?1.048-m:m,strength*[.156,.168,.127,.072,.169][i],z[0]+arc*[.59,.82,1,1.08,1.33][i]))
 }
 return {...p,design:'spool',colors,inkColors,light,lch:colors.map(hexLch),inkLch:inkColors.map(hexLch),ground:colors[0],groundLch:hexLch(colors[0])}
}
export function spool(seed,used,early){
 const nodes=[],signals=[],parents=[],r=rng(seed),pick=a=>a[Math.floor(r()*a.length)]
 function add(form,inputs={},params={},out='field'){
  nodes.push({form,inputs,params})
  return (nodes.length-1)+'.'+out
 }
 function borrow(k){
  const s=pick(pool[k].filter(t=>!used.has(t.id)&&!parents.includes(t.id)))
  if(!s)throw Error('No free '+k+' donor')
  signals.push(s);parents.push(s.id)
  return bank[s.id][s.j].params
 }
 const t=borrow('kelvin'),shape=borrow('shapes'),pen=borrow('hatching')
 const type=pick(['waves','gyroid','fbm']),air=borrow(type),p=inks(seed)
 const paper=add('normalize',{a:add(type,{},{...air,frequency:.67+r()*1.51})})
 const subject=add('shapes',{},{...shape,seed})
 const map={cx:t.cx*1.36,cy:t.cy*1.36,zoom:t.zoom,boundary:'mirror',radius:.078+.54*t.radius}
 const lens=a=>add('transform/kelvin/scalar',{a},map)
 const stroke=field=>add('hatching',{field},{...pen,lineFrequency:Math.min(11,pen.lineFrequency),lineSharpness:Math.min(7,pen.lineSharpness),
  lineWidth:.189+.24*r(),baseCoverage:.014},'coverage')
 const mask=early?lens(stroke(subject)):stroke(lens(subject))
 const background=add('applyPalette',{field:paper},{colors:p.colors},'color')
 // One continuous painted plane under the cut linework.
 const glaze=add('glaze',{field:paper},{baseAbsorption:.37,concentrationScale:1.34,colors:p.inkColors},'color')
 const color=add('composite',{background,foreground:glaze,mask},{opacity:.9+.1*r(),blend:'normal'},'color')
 const base=add('art',{color},{seed},'art')
 add('post/soften',{base},{blurRadius:.91/900,secondaryRadius:1.28/900,blendAmount:.61},'art')
 audit(nodes)
 const g=compile(nodes)
 validateProgram(g);assertDistinctBlends(g)
 g.colorPalette=p
 g.lineage={kind:'keeper-forest',experiment:'spool',mode:early?'before':'after',parents,signals,seed,type,profile:shape.profile,shape:shape.shape,
  material:'glaze',colorDesign:'spool',forms:nodes.map(n=>n.form),edges:nodes.flatMap(n=>Object.entries(n.inputs).map(([k,x])=>nodes[parseInt(x)].form+'>'+k+'>'+n.form))}
 parents.forEach(id=>used.add(id))
 return g
}
export function spoolSet(early){
 const used=new Set()
 return Array.from({length:64},(_,i)=>spool(1026790000+i,used,early))
}
