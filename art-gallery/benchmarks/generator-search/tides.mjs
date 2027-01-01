// Seed a set of paths directly on a contour. The paths grow together,
// with space for a second independent keeper field to show through.
import fs from 'node:fs'
import {rng} from '../../dist/engine.js'
import {contourCurves,context} from '../../dist/fields.js'
import {hexLch,oklchHex,samplePalette} from '../../dist/continuous-palette.js'
import {assertDistinctBlends} from '../../dist/guided-blends.js'
import {compile} from '../typed-grammar/language/compile.mjs'
import {audit} from './forest.mjs'

const read=k=>JSON.parse(fs.readFileSync('../../dist/atelier/runs/references/'+k+'.json'))
const bank=read('forest')
const models=bank.flatMap((nodes,id)=>nodes.flatMap(({form,params},j)=>form==='growth'?[{id,j,params}]:[]))
const grounds=read('signals').filter(s=>s.broad>.61&&s.sd>.055&&!s.nodes.some(n=>['isocontour','mix','growth','linearRemap','shapes'].includes(n.form)||n.form.startsWith('deform/')))
export function tideColors(seed){
 const palette=samplePalette((seed^0x53a9c271)>>>0).palette
 const z=palette.latents
 if(z[11]<.12)return palette
 const h=z[0],k=h+(z[6]<.5?-1:1)*(.23+.2*z[1]),light=z[5]>.76
 const colors=[
  oklchHex(.115+.125*z[3],.035+.036*z[8],h),
  oklchHex(.34+.09*z[3],.075+.055*z[2],h+.025),
  oklchHex(.59+.085*z[9],.105+.08*z[2],k-.04),
  oklchHex(.72+.077*z[4],.14+.06*z[8],k),
  oklchHex(.87+.097*z[4],.06+.04*z[7],k+.053)
 ]
 if(light)colors.reverse()
 return {...palette,design:'tides',colors,lch:colors.map(hexLch)}
}
function measure(curves){
 const paths=curves.map(({points,closed})=>{
  let length=0,area=0,margin=.5
  for(let i=0;i<points.length;i++){
   const [x,y]=points[i],[u,v]=points[(i+1)%points.length]
   margin=Math.min(margin,x,y,1-x,1-y)
   if(closed||i+1<points.length)length+=Math.hypot(u-x,v-y)
   area+=x*v-y*u
  }
  return {length,closed,area:Math.abs(area)/2,margin}
 })
 return paths.sort((a,b)=>b.length-a.length)
}
export function tide(seed,seen,mode,channel='age'){
 const r=rng(seed),pick=a=>a[Math.floor(r()*a.length)]
 const source=pick(models.filter(s=>!seen.has(s.id)))
 const candidates=grounds.filter(s=>s.id!==source.id&&!seen.has(s.id))
 const palette=tideColors(seed)
 mode??=pick(['islands','islands','banks','cells','single'])
 const material=pick(['relief','relief','applyPalette','relief','glaze'])
 const deform=pick(['bend','twist','noise','taper','wave'])
 const count=22+Math.floor(35*r())
 const strength=.75+.18*r()
 const config=source.params
 const spacing=.011+r()*.008
 const growth={...config,seed,iterations:count,channel,retainHistory:true,historyInterval:2+Math.floor(r()*7),
  subdivisionSpacing:spacing,maxCurvePoints:220+Math.floor(220*r()),neighborSpacing:spacing*(1+.65*r()),guideInfluence:config.guideInfluence*.43,
  repulsionRadius:.012+.012*r(),repulsionStrength:.044+.122*r(),strokeWidth:.0021+.005*r(),
  springStrength:.17+.18*r(),flowInfluence:.0015,growthVelocity:[r()-.5,r()-.5]}
 const paint=material==='relief'?{light:r(),lightElevation:.47+.31*r(),slopeStrength:1.3+3.5*r(),ambient:.39+.18*r(),diffuse:.64,specular:.07+.25*r(),shininess:11+16*r()}:{}
 let last
 for(let attempt=0;attempt<220;attempt++){
  const b=pick(candidates)
  const nodes=[]
  function emit(form,inputs,params={},port='field'){
   nodes.push({form,inputs,params})
   return nodes.length-1+'.'+port
  }
  const angle=r()*Math.PI*2
  const dist=mode==='islands'?.24+r()*.11:.03+r()*.16
  const radius=mode==='islands'?.056+.048*r():mode==='banks'?.044+.16*r():.138+.165*r()
  const axis=r()*Math.PI*2
  const start=mode==='cells'?emit('cells',{},{siteCount:2+Math.floor(r()*6),distanceMode:'nearest',seed:Math.floor(r()*2147483647)}):
   emit('shapes',{},{shape:mode==='banks'?'band':mode==='islands'?'spots':'circle',profile:'soft',
    x:.5+Math.cos(angle)*dist,y:.5+Math.sin(angle)*dist,radius,angle:axis,softness:.022})
  const warp=emit('deform/'+deform,{a:start},{amount:.13+.51*r(),angle:r()*6.28,frequency:.17+.55*r(),phase:r()*6,
   seed:Math.floor(r()*2147483647),reverse:r()<.5,cx:.2*r()-.1,cy:.2*r()-.1,boundary:'clamp'})
  const contour=emit('isocontour',{a:warp},{isoLevel:mode==='cells'?.12+.21*r():.5})
  const trace=emit('growth',{initialContours:contour},growth)
  const offset=nodes.length,ref=x=>x.replace(/^\d+/,i=>Number(i)+offset)
  for(const n of b.nodes)emit(n.form,Object.fromEntries(Object.entries(n.inputs).map(([k,x])=>[k,ref(x)])),n.params)
  const wash=emit('linearRemap',{a:ref(b.port)},{inputMin:b.mean-2.45*b.sd,inputMax:b.mean+2.45*b.sd,outputMin:.1,outputMax:.9})
  const field=emit('mix',{a:wash,b:trace},{amount:strength})
  const color=emit(material,{field},{...paint,colors:palette.colors},'color')
  emit('art',{color},{seed},'art')
  try{
   audit(nodes)
   const g=compile(nodes)
   assertDistinctBlends(g)
   const layer=g.images[0]
   // These are the actual marching-squares vertices consumed by growth.
   const paths=measure(contourCurves(layer.field.b.initialContours,{...context(900),nativeResolution:true}))
   const total=paths.reduce((sum,p)=>sum+p.length,0)
   if(total<.86||total>4.5||paths.length>9)continue
   if(mode==='islands'&&(paths.length!==3||paths.some(p=>!p.closed||p.margin<.037)||paths[0].area<1.22*paths[1].area))continue
   if(mode==='single'&&(paths.length!==1||!paths[0].closed||paths[0].margin<.046))continue
   if(mode==='banks'&&(paths.length<2||paths[1].length<.38))continue
   if(mode==='cells'&&paths.filter(p=>p.closed&&p.area>.002).length<2)continue
   if(material==='relief')layer.normalBoundary='frame'
   g.colorPalette=palette
   g.lineage={kind:'keeper-forest',experiment:'tides',colorDesign:'tides',mode,material,seed,paths,channel,deform,
    parents:[source.id,b.id],signals:[source,b].map(({id,j})=>({id,j})),forms:nodes.map(n=>n.form),
    edges:nodes.flatMap(n=>Object.entries(n.inputs).map(([k,x])=>nodes[parseInt(x)].form+'>'+k+'>'+n.form))}
   for(const id of g.lineage.parents)seen.add(id)
   return g
  }catch(e){last=e}
 }
 throw last??Error('Missing curves '+mode)
}
export function tideBatch(channel){
 const seen=new Set()
 return Array.from({length:64},(_,i)=>{
  if(i%32===0)seen.clear()
  return tide(156000000+i,seen,undefined,channel)
 })
}
