// 110 uses an edge reader on an earlier painting. Let the last
// trace value carry the seed color along a current. Reprint a single
// channel of that painting through a separate large-scale field.
import fs from 'node:fs'
import {rng} from '../../dist/engine.js'
import {assertDistinctBlends} from '../../dist/guided-blends.js'
import {compile} from '../typed-grammar/language/compile.mjs'
import {audit} from './forest.mjs'
import {tideColors} from './tides.mjs'
const read=k=>JSON.parse(fs.readFileSync('../../dist/atelier/runs/references/'+k+'.json'))
const bank=read('forest')
const water=bank.flatMap((g,id)=>g.flatMap(({form,params},j)=>form==='fluid'?[{id,j,params}]:[]))
const skip=new Set(['fluid','mix','multiply','glaze','artworkChannel','linearRemap','traceFlow','physarum','flame','reaction','deposition','growth','add'])
const sources=read('signals').filter(s=>s.nodes.length<=5&&s.sd>.08&&s.nodes.every(n=>!skip.has(n.form)&&!n.form.includes('/')))
const seeds=sources.filter(s=>s.broad>.26&&s.broad<.82)
const screens=sources.filter(s=>s.broad>.82)
export function cinder(seed,used,density){
 const r=rng(seed),pick=a=>a[Math.floor(r()*a.length)],free=a=>a.filter(t=>!used.has(t.id))
 const fields=free(seeds),grounds=free(screens),flows=free(water)
 const p=tideColors(seed)
 const trace={seed,strokeCount:Math.floor(1180+r()*3010),steps:Math.floor(51+r()*64),strokeOpacity:.31+.31*r(),strokeRadius:.54+.51*r(),speedScale:.58+.7*r()}
 const channel=density?'density':'edge'
 const warp=pick(['none','none','none','rotate','dihedral','mirrorXY','mirrorX'])
 const map={count:pick([2,3,4,5,6,8]),angle:r()*Math.PI}
 if(warp.startsWith('mirror'))delete map.count
 const bias=.13+.29*r(),gain=1.5+.8*r()
 let last
 for(let i=0;i<600;i++){
  const a=pick(fields),b=pick(grounds),c=pick(flows)
  if(!a||!b||!c)break
  const parents=[a.id,b.id,c.id]
  if(new Set(parents).size!==3)continue
  const nodes=[...a.nodes]
  const add=(form,inputs,params={},port='field')=>{
   nodes.push({form,inputs,params})
   return nodes.length-1+'.'+port
  }
  const flow=add('fluid',{},c.params,'velocity')
  const stroke=add('traceFlow',{field:a.port,flow},trace,'value')
  // A light-absorbing wash turns the individual paths into a surface.
  const wash=add('glaze',{field:stroke},{colors:p.inkColors,baseAbsorption:.82,concentrationScale:2.65},'color')
  const artwork=add('art',{color:wash},{seed},'art')
  const wire=add('artworkChannel',{artwork},{channel})
  const off=nodes.length,remap=x=>x.replace(/^\d+/,v=>Number(v)+off)
  for(const n of b.nodes)add(n.form,Object.fromEntries(Object.entries(n.inputs).map(([k,v])=>[k,remap(v)])),n.params)
  const aperture=add('linearRemap',{a:remap(b.port)},{inputMin:0,inputMax:1,outputMin:bias,outputMax:gain})
  const film=add('multiply',{a:wire,b:aperture})
  const field=warp==='none'?film:add('transform/'+warp+'/scalar',{a:film},map)
  const color=add('applyPalette',{field},{colors:p.colors},'color')
  add('art',{color},{seed},'art')
  try{
   audit(nodes)
   const g=compile(nodes)
   assertDistinctBlends(g)
   g.colorPalette=p
   g.lineage={kind:'keeper-forest',experiment:'cinder',seed,mode:channel,parents,warp,material:'glaze',colorDesign:'tides',
    signals:[a,b,c].map(({id,j})=>({id,j})),forms:nodes.map(n=>n.form),
    edges:nodes.flatMap(n=>Object.entries(n.inputs).map(([k,x])=>nodes[parseInt(x)].form+'>'+k+'>'+n.form))}
   parents.forEach(id=>used.add(id))
   return g
  }catch(e){last=e}
 }
 throw last??Error('No independent field to carry stroke detail')
}
export function cinderBatch(density){
 const used=new Set()
 return Array.from({length:64},(_,i)=>{
  if(i%16===0)used.clear()
  return cinder(711000000+i,used,density)
 })
}
