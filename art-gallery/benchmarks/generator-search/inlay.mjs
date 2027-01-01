// The keeper triplets differ in exactly which brush output receives
// light. Keep the donor channel and ask whether the edge should be
// keyed to the joints or cut straight through the pattern.
import fs from 'node:fs'
import {rng} from '../../dist/engine.js'
import {context,field} from '../../dist/fields.js'
import {renderPrograms} from '../../dist/program-format.js'
import {compile} from '../typed-grammar/language/compile.mjs'
import {validateProgram} from '../../dist/hybrid-genome.js'
import {assertDistinctBlends} from '../../dist/guided-blends.js'
import {audit} from './forest.mjs'
import {pigments} from './cambium.mjs'

const bank=JSON.parse(fs.readFileSync('../../dist/atelier/runs/references/forest.json'))
const index={},models=[]
for(const [id,row] of bank.entries())for(const [j,n] of row.entries()){
 ;(index[n.form]??=[]).push({id,j})
 if(n.form!=='relief')continue
 const h=row[parseInt(n.inputs.field)]
 if(h?.form!=='hatching')continue
 const c=row[parseInt(h.inputs.field)]
 if(c?.form==='cells')models.push({id,mode:c.params.distanceMode,channel:n.inputs.field.split('.')[1]})
}
if(models.length!==6)throw Error('Expected the six cells to hatch to relief chains')
export function workshop(seed,used){
 const r=rng(seed),pick=a=>a[Math.floor(r()*a.length)],parents=[],signals=[],nodes=[]
 function borrow(form,condition=()=>true){
  const s=pick(index[form].filter(x=>!used.has(x.id)&&!parents.includes(x.id)&&condition(bank[x.id][x.j])))
  if(!s)throw Error('No remaining '+form+' donor')
  parents.push(s.id);signals.push(s)
  return {...bank[s.id][s.j].params}
 }
 function add(form,inputs={},params={},port='field'){
  nodes.push({form,inputs,params})
  return nodes.length-1+'.'+port
 }
 function finish(color,p,experiment,labels,fit){
  add('art',{color},{seed},'art')
  audit(nodes)
  const g=compile(nodes)
  for(const t of g.images)if(t.treatment==='relief')t.normalBoundary='frame'
  if(fit)fit(g)
  g.colorPalette=p
  g.lineage={kind:'keeper-forest',experiment,...labels,parents,signals,seed,material:'relief',
   colorDesign:p.design,forms:nodes.map(n=>n.form),
   edges:nodes.flatMap(n=>Object.entries(n.inputs).map(([key,v])=>nodes[parseInt(v)].form+'>'+key+'>'+n.form))}
  validateProgram(g);validateProgram(renderPrograms(g));assertDistinctBlends(g)
  parents.forEach(id=>used.add(id))
  return g
 }
 return {r,pick,borrow,add,finish,parents,signals}
}
export function inlay(seed,used,linked,mode){
 const {r,pick,add,borrow,finish}=workshop(seed,used)
 const model=pick(mode?models.filter(m=>m.mode===mode):models),p={...pigments(seed),design:'inlay'}
 const kind=pick(['waves','fbm','gyroid','ridged'])
 const broad=borrow(kind,n=>!Object.keys(n.inputs).length)
 broad.frequency=.68+1.62*r()
 if(kind==='waves')Object.assign(broad,{planeFrequency:.6+1.2*r(),radialFrequency:.8+1.9*r()})
 if('octaves' in broad)broad.octaves=3
 const zone=add('normalize',{a:add(kind,{},broad)})
 const rule=borrow('cells',t=>t.params.distanceMode===model.mode)
 const sites=5+Math.floor(r()*r()*54)
 const grain=add('cells',{},{...rule,siteCount:sites})
 const pen=borrow('hatching')
 const marks=add('hatching',{field:grain},{...pen,lineFrequency:2.5+3.6*r(),
  lineWidth:.29+.31*r(),lineSharpness:2.6+3.1*r(),baseCoverage:.24+.21*r()},model.channel)
 const backing=add('applyPalette',{field:zone},{colors:p.colors},'color')
 const print=add('relief',{field:marks},{...borrow('relief'),colors:p.inkColors,
  lightElevation:.76+.51*r(),ambient:.49+.19*r(),diffuse:.49+.21*r(),specular:.043+.082*r(),slopeStrength:1.03+2.27*r()},'color')
 const influence=.28+.41*r(),share=.21+.49*r()
 const edge=linked?add('mix',{a:zone,b:grain},{amount:influence}):zone
 const mask=add('threshold',{a:edge},{sharpness:32+85*r(),amount:.5})
 const result=add('composite',{background:backing,foreground:print,mask},{blend:'normal',opacity:.975},'color')
 const labels={mode:linked?'joints':'open',model,kind,sites,share,influence}
 return finish(result,p,'inlay',labels,g=>{
  // Cover comparable areas on both sides. The height input varies
  // with cell spacing and the broad field chosen by this drawing.
  const cut=g.images[2].mask
  const v=field(renderPrograms(g).images[2].mask.a,{...context(192),nativeResolution:true}).slice().sort()
  cut.amount=v[Math.floor((1-share)*v.length)]
  if(!(cut.amount>v[0]&&cut.amount<v.at(-1)))throw Error('Flat inlay gate')
 })
}
export function inlaySet(linked){
 const used=new Set()
 return Array.from({length:64},(_,i)=>inlay(1440200000+19*i,used,linked))
}
