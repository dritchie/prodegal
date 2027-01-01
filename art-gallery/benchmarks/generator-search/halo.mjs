// The rough luminous cavities in saved 053-55 vary the relationship
// between the main island and fine traces. Grow a single silhouette
// from a keeper and offset radial falloff, then draw on that surface
// or let a second, structurally independent keeper cross it.
import fs from 'node:fs'
import {rng} from '../../dist/engine.js'
import {hexLch,oklchHex} from '../../dist/continuous-palette.js'
import {assertDistinctBlends} from '../../dist/guided-blends.js'
import {compile} from '../typed-grammar/language/compile.mjs'
import {audit} from './forest.mjs'
import {threadColors} from './threads.mjs'
const read=k=>JSON.parse(fs.readFileSync('../../dist/atelier/runs/references/'+k+'.json'))
const avoid=new Set(['traceFlow','linearRemap','gradient','curl','artworkChannel','flame','reaction','growth','constant','threshold','ridge','shapes','multiply'])
const fields=read('signals').filter(t=>t.sd>.06&&t.nodes.length<=5&&t.nodes.every(n=>!avoid.has(n.form)&&!n.form.includes('transform/')&&!n.form.includes('symmetry/')))
const surfaces=fields.filter(t=>t.broad>.32), guides=fields.filter(t=>t.broad>.57)
const paints=read('forest').flatMap((g,id)=>g.flatMap(({form,params},j)=>form==='relief'?[{id,j,params}]:[]))
const rgb=hex=>[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16)/255)
export function halo(seed,used,cross,open=false){
 const r=rng(seed),pick=a=>a[Math.floor(r()*a.length)]
 const palette=threadColors(seed),z=palette.latents
 const pale=hexLch(palette.colors[0])[0]>.6
 const ink=z[11]<.12?palette.accent:oklchHex(pale?.36:.8,.17,hexLch(palette.colors[2])[2]+.37+.25*z[7])
 Object.assign(palette,{accent:ink,accentLch:hexLch(ink)})
 const symmetry=open?'none':pick(['dihedral','dihedral','rotate','none','none'])
 const motion=r()<.48?'gradient':'curl'
 const mapping={count:pick([3,4,5,6,7,8,10]),angle:r()*Math.PI}
 const x=symmetry==='none'?.38+.24*r():.53+.15*r()
 const y=symmetry==='none'?.375+.25*r():.46+.16*r()
 const shape={seed,profile:'soft',shape:'circle',x,y,radius:.124+r()*.162,softness:.051+.105*r()}
 const trace={seed,strokeCount:Math.floor(90+r()*345),steps:Math.floor(49+r()*123),strokeOpacity:.265+.31*r(),strokeRadius:.7+.53*r(),speedScale:.46+.45*r()}
 const amount=.49+.47*r(),opacity=.46+.47*r()
 const threshold={amount:.26+.19*r(),sharpness:6+13*r()}
 const available=a=>a.filter(t=>!used.has(t.id))
 const first=available(surfaces),second=available(guides),lights=available(paints)
 let last
 for(let trial=0;trial<500;trial++){
  const a=pick(first),b=pick(second),c=pick(lights)
  if(!a||!b||!c)break
  if(new Set([a.id,b.id,c.id]).size!==3)continue
  const nodes=[...a.nodes]
  const add=(form,inputs,params={},port='field')=>{
   nodes.push({form,inputs,params})
   return nodes.length-1+'.'+port
  }
  const signal=add('linearRemap',{a:a.port},{inputMin:a.mean-1.68*a.sd,inputMax:a.mean+1.68*a.sd,outputMin:.24,outputMax:1})
  const rim=add('ridge',{a:add('shapes',{},shape)})
  const island=add('threshold',{a:add('multiply',{a:rim,b:signal})},threshold)
  const field=symmetry==='none'?island:add('transform/'+symmetry+'/scalar',{a:island},mapping)
  // Require the unused alternative to be compatible too. Reserve the
  // second source in both random streams, never put dead nodes in a graph.
  try{
   audit([...nodes,...b.nodes])
   let source=field
   if(cross){
    const start=nodes.length,shift=p=>start+parseInt(p)+'.'+p.split('.')[1]
    for(const t of b.nodes)add(t.form,Object.fromEntries(Object.entries(t.inputs).map(([k,v])=>[k,shift(v)])),t.params)
    source=shift(b.port)
   }
   const flow=add(motion,{field:source},{amount},'velocity')
   const mask=add('traceFlow',{field:source,flow},trace,'coverage')
   const background=add('relief',{field},{...c.params,colors:palette.colors,slopeStrength:2.2+3.3*r(),ambient:.44,diffuse:.76,specular:.23},'color')
   const foreground=add('solidColor',{},{color:rgb(ink)},'color')
   const color=add('composite',{foreground,background,mask},{opacity,blend:'normal'},'color')
   add('art',{color},{seed},'art')
   audit(nodes)
   const g=compile(nodes)
   for(const image of g.images)if(image.treatment==='relief')image.normalBoundary='frame'
   assertDistinctBlends(g)
   g.colorPalette=palette
   const donors=cross?[a,c,b]:[a,c],parents=donors.map(t=>t.id)
   g.lineage={kind:'keeper-forest',experiment:'halo',seed,mode:cross?'cross':'follow',parents,motion,symmetry,mapping,colorDesign:'tides',
    signals:donors.map(({id,j})=>({id,j})),forms:nodes.map(n=>n.form),
    edges:nodes.flatMap(n=>Object.entries(n.inputs).map(([k,v])=>nodes[parseInt(v)].form+'>'+k+'>'+n.form))}
   for(const id of [...parents,b.id])used.add(id)
   return g
  }catch(e){last=e}
 }
 throw last??Error('No compatible relief and guide')
}
export function haloBatch(cross){
 const used=new Set()
 return Array.from({length:64},(_,i)=>{
  if(i%32===0)used.clear()
  return halo(540000000+i,used,cross)
 })
}
