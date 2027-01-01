// A keeper field states where a folding screen meets a soft disk.
// Their crossing is a contour. Use its distance to carry a second
// material, with strokes across the contour or tangent to it.
import fs from 'node:fs'
import {rng} from '../../dist/engine.js'
import {hexLch,oklchHex,samplePalette} from '../../dist/continuous-palette.js'
import {assertDistinctBlends} from '../../dist/guided-blends.js'
import {validateProgram} from '../../dist/hybrid-genome.js'
import {compile} from '../typed-grammar/language/compile.mjs'
import {audit} from './forest.mjs'
const read=k=>JSON.parse(fs.readFileSync('../../dist/atelier/runs/references/'+k+'.json'))
const bank=read('forest')
const lamps=bank.flatMap((g,id)=>g.flatMap(({form,params},j)=>form==='relief'?[{id,j,params}]:[]))
const barred=new Set(['artworkChannel','advect','fold','shapes','linearRemap','difference','threshold','invert','traceFlow','multiply','curl','gradient','reaction','flame','growth','physarum'])
const candidates=read('signals').filter(t=>t.sd>.052&&t.nodes.length<=5&&t.nodes.every(n=>!barred.has(n.form)&&!n.form.includes('/')))
const grains=candidates.filter(t=>t.broad<.54)
const profiles=candidates.filter(t=>t.broad>.74&&t.sd<.33)
export function eclipsePalette(seed){
 const p=samplePalette((seed^0xe8f15a7c)>>>0).palette,z=p.latents
 if(z[11]<.108)return p
 const h=z[0],k=h+(z[6]<.5?-1:1)*(.247+.197*z[1]),light=z[5]>.78
 const colors=[
  oklchHex(.166+.084*z[3],.072+.043*z[8],h),
  oklchHex(.255+.078*z[8],.104+.046*z[2],h+.027),
  oklchHex(.352+.065*z[8],.092+.053*z[2],h+.039),
  oklchHex(.477+.09*z[4],.107+.056*z[2],k),
  oklchHex(.62+.103*z[9],.127+.043*z[7],k+.048)]
 const inkColors=[
  oklchHex(.26+.068*z[3],.076,h-.04),
  oklchHex(.464+.064*z[7],.121,h),
  oklchHex(.71+.06*z[9],.13,k-.029),
  oklchHex(.829+.049*z[4],.09,k),
  oklchHex(.935+.05*z[1],.046,k+.06)]
 if(light){
  colors.reverse(); inkColors.reverse()
  colors[0]=oklchHex(.835+.128*z[4],.063,k+.056)
  inkColors[3]=oklchHex(.28,.09,k)
  inkColors[4]=oklchHex(.13,.068,h)
 }
 return {...p,colors,inkColors,ground:colors[0],lch:colors.map(hexLch),inkLch:inkColors.map(hexLch),groundLch:hexLch(colors[0]),design:'eclipse'}
}
export function eclipse(seed,used,tangent,open=false){
 const r=rng(seed),pick=a=>a[Math.floor(r()*a.length)],free=a=>a.filter(t=>!used.has(t.id))
 const fields=free(profiles),accents=free(grains),lighting=free(lamps)
 const palette=eclipsePalette(seed)
 const sectors=pick([2,3,4,4,5,6,6,8,10,12])
 const centered=r()<.48,offset=centered?0:.076+.156*r(),theta=2*Math.PI*r()
 const disk={shape:'circle',profile:'soft',seed,x:.5+offset*Math.cos(theta),y:.5+offset*Math.sin(theta),
             radius:.19+.178*r(),softness:.07+.11*r(),strength:1}
 const span=.44+.36*r(),motion=tangent?'curl':'gradient'
 // Open the loop by sending part of the angular profile beyond
 // the range of the disk. Keep the same donors and stroke settings.
 const q=rng(seed^0x49b2e97),shape=['band','spots','circle','band','spots'][Math.floor(q()*5)]
 const angle=q()*Math.PI,reach=.174+.136*q()
 if(open)Object.assign(disk,{shape,angle,x:.5+Math.cos(theta)*reach,y:.5+Math.sin(theta)*reach,
  radius:shape==='band'?.098+.153*q():.142+.159*q(),softness:.071+.112*q()})
 const cut={amount:.061+.137*r(),sharpness:9+24*r()}
 const trace={seed,strokeCount:Math.floor(1260+3100*r()),steps:Math.floor(40+55*r()),strokeOpacity:.42+.32*r(),strokeRadius:.49+.56*r(),speedScale:.46+.54*r()}
 const strength=.42+.49*r(),opacity=.49+.43*r()
 let last
 for(let trial=0;trial<600;trial++){
  const a=pick(fields),b=pick(accents),c=pick(lighting)
  if(!a||!b||!c)break
  const parents=[a.id,b.id,c.id]
  if(new Set(parents).size!==3)continue
  const nodes=[...a.nodes]
  const add=(form,inputs,params={},port='field')=>{
   nodes.push({form,inputs,params})
   return nodes.length-1+'.'+port
  }
  const plane=open?add('transform/dihedral/scalar',{a:a.port},{angle,count:sectors}):add('fold',{a:a.port},{sectors})
  const arc=add('linearRemap',{a:plane},{inputMin:0,inputMax:1,outputMin:.5-span*(open?1.13:.5),outputMax:.5+span*(open?1.13:.5)})
  const wheel=add('shapes',{},disk)
  const gap=add('difference',{a:wheel,b:arc})
  const belt=add('invert',{a:add('threshold',{a:gap},cut)})
  const flow=add(motion,{field:gap},{amount:strength},'velocity')
  const mask=add('traceFlow',{field:belt,flow},trace,'coverage')
  const off=nodes.length,remap=x=>x.replace(/^\d+/,v=>Number(v)+off)
  for(const n of b.nodes)add(n.form,Object.fromEntries(Object.entries(n.inputs).map(([k,v])=>[k,remap(v)])),n.params)
  const chroma=add('multiply',{a:belt,b:remap(b.port)})
  const background=add('applyPalette',{field:belt},{colors:palette.colors},'color')
  const foreground=add('relief',{field:chroma},{...c.params,colors:palette.inkColors,slopeStrength:2+2.9*r(),ambient:.41+.15*r(),diffuse:.61+.16*r(),specular:.117+.127*r(),lightElevation:.60+.21*r(),shininess:12+29*r()},'color')
  const color=add('composite',{foreground,background,mask},{opacity,blend:'normal'},'color')
  add('art',{color},{seed},'art')
  try{
   audit(nodes)
   const g=compile(nodes)
   g.images.find(i=>i.treatment==='relief').normalBoundary='frame'
   g.images[2].mask.source.flow.flowBoundary='frame'
   validateProgram(g)
   assertDistinctBlends(g)
   g.colorPalette=palette
   g.lineage={kind:'keeper-forest',experiment:open?'openArc':'eclipse',seed,mode:motion,parents,sectors,offset:open?reach:offset,material:'relief',colorDesign:'eclipse',
    signals:[a,b,c].map(({id,j})=>({id,j})),forms:nodes.map(n=>n.form),
    edges:nodes.flatMap(n=>Object.entries(n.inputs).map(([k,x])=>nodes[parseInt(x)].form+'>'+k+'>'+n.form))}
   parents.forEach(id=>used.add(id))
   return g
  }catch(e){last=e}
 }
 throw last??Error('No independent grain for the folded surface')
}
export function eclipseBatch(tangent,open=false){
 const used=new Set()
 return Array.from({length:64},(_,i)=>{
  if(i%16===0)used.clear()
  return eclipse(681000000+i,used,tangent,open)
 })
}
