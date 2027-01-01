// Repeat a folded keeper motif on a logarithmic lattice. All angular
// periods have an integer number of sectors, including at the seam.
import fs from 'node:fs'
import {rng} from '../../dist/engine.js'
import {assertDistinctBlends} from '../../dist/guided-blends.js'
import {validateProgram} from '../../dist/hybrid-genome.js'
import {compile} from '../typed-grammar/language/compile.mjs'
import {audit} from './forest.mjs'
import {pigments} from './cambium.mjs'

const bank=JSON.parse(fs.readFileSync('../../dist/atelier/runs/references/forest.json'))
const pool={waves:[],gyroid:[],fbm:[],shapes:[],traceFlow:[],gabor:[],ridged:[],relief:[]}
for(const [id,nodes] of bank.entries())for(const [j,n] of nodes.entries()){
 if(!Object.hasOwn(pool,n.form))continue
 if(['waves','gyroid','fbm','ridged','gabor'].includes(n.form)&&Object.keys(n.inputs).length)continue
 pool[n.form].push({id,j})
}
// The renderer probes a quarter pixel along x and y to choose a mip
// level. A probe crossing atan2's cut can average an entire motif. For
// a primitive integer ray (p,q), p*y-q*x at every pixel center has one
// common phase modulo 1, in pixels. Keep that phase and both probes
// strictly in the same interval. Rotations by a sector are equivalent.
export function safeRay(map){
 const {cx,cy,sectors,angle}=map
 let best=Infinity,fit
 for(let p=-3;p<=3;p++)for(let q=-3;q<=3;q++){
  if(Math.abs(p)!==1&&Math.abs(q)!==1)continue
  const a=Math.atan2(q,p),d=(a-angle)*sectors/(2*Math.PI)
  const err=Math.abs(d-Math.round(d))
  const lo=.025-Math.min(0,p/4,-q/4),hi=.975-Math.max(0,p/4,-q/4)
  if(lo>=hi||err>=best)continue
  const len=Math.hypot(p,q)
  for(let j=0;j<=1280;j++){
   const shift=(j%2?1:-1)*Math.ceil(j/2)/90000
   const cost=err+Math.abs(shift)*5
   if(cost>=best)break
   const x=cx-q*shift/len,y=cy+p*shift/len
   const safe=[900,192,96].every(n=>{
    const w=(p-q)*.5-(p*y-q*x)*n,t=w-Math.floor(w)
    return t>lo&&t<hi
   })
   if(!safe)continue
   fit={...map,cx:x,cy:y,angle:(a+2*Math.PI)%(2*Math.PI)}
   best=cost
   break
  }
 }
 if(!fit)throw Error('No continuous log-polar footprint')
 return fit
}
export function golden(seed,seen,turn,align=false){
 const r=rng(seed),pick=a=>a[Math.floor(r()*a.length)]
 const nodes=[],signals=[],parents=[]
 function borrow(key){
  const s=pick(pool[key].filter(t=>!seen.has(t.id)&&!parents.includes(t.id)))
  if(!s)throw Error('No remaining '+key+' donor')
  signals.push(s);parents.push(s.id)
  return {...bank[s.id][s.j].params}
 }
 function add(form,inputs={},params={},out='field'){
  nodes.push({form,inputs,params})
  return nodes.length-1+'.'+out
 }
 const p={...pigments(seed),design:'golden'}
 const source=pick(['gyroid','waves','fbm'])
 const w=add(source,{},{...borrow(source),frequency:.67+1.49*r(),...(source==='fbm'?{octaves:2}:{})})
 const wash=add('normalize',{a:w})
 const type=pick(['gabor','waves','ridged','gyroid'].filter(x=>x!==source))
 const sample=borrow(type)
 if(type==='gabor')Object.assign(sample,{cellFrequency:3.5+7*r(),carrierFrequency:5+6*r()})
 else sample.frequency=2.36+4.2*r()
 const stamp=add(type,{},sample)
 const tone=add('linearRemap',{a:stamp},{inputMin:0,inputMax:1,outputMin:.28,outputMax:1.17})
 const size=.04+.23*r(),lobes=2+Math.floor(6*r()),dy=(r()-.33)*1.35/lobes
 const aperture=add('shapes',{},{...borrow('shapes'),seed,shape:'circle',profile:'soft',
  x:.5+size*Math.cos(dy),y:.5+size*Math.sin(dy),radius:.383-size,softness:.037,invert:false,strength:1})
 const stampField=add('multiply',{a:tone,b:aperture})
 const fold=add('symmetry/dihedral/scalar',{a:stampField},{count:lobes,angle:Math.PI*r()})
 const phi=r()*Math.PI*2,dist=r()<.24?r()*.19:.2+.516*r()
 const sectors=4+Math.floor(8*r()),angle=r()*Math.PI*2
 // Match radial spacing to perimeter spacing. For successive levels
 // the rotating member advances by an irrational fraction of a sector.
 const ratio=Math.exp(Math.PI*2/sectors*(.64+.47*r()))
 const advance=(r()<.5?-1:1)*(.5*(Math.sqrt(5)-1))
 const spiral=turn?advance:0
 const view={cx:dist*Math.cos(phi),cy:dist*Math.sin(phi),sectors,angle,
  ratio,spiral,radius:.23+.27*r(),boundary:'repeat',zoom:1}
 const tiled=add('transform/logPolar/scalar',{a:fold},align?safeRay(view):view)
 const body=add('mix',{a:tiled,b:wash},{amount:.34})
 const mask=add('threshold',{a:body},{amount:.345+.112*r(),sharpness:42+35*r()})
 const flow=add('curl',{field:body},{amount:.46+.55*r()},'velocity')
 const strokes=add('traceFlow',{field:body,flow},{...borrow('traceFlow'),seed,strokeCount:2750+Math.floor(3400*r()),
  strokeRadius:.55+.29*r(),strokeOpacity:.14+.15*r(),steps:24+Math.floor(40*r()),speedScale:.35+.46*r()},'coverage')
 const air=add('add',{a:wash,b:strokes})
 const background=add('applyPalette',{field:air},{colors:p.colors},'color')
 const foreground=add('relief',{field:body},{...borrow('relief'),colors:p.inkColors,ambient:.52+.06*r(),diffuse:.54+.14*r(),
  lightElevation:.72+.44*r(),slopeStrength:1.9+2.45*r(),specular:.08+.13*r()},'color')
 const out=add('composite',{background,foreground,mask},{opacity:.97,blend:'normal'},'color')
 add('art',{color:out},{seed},'art')
 audit(nodes)
 const g=compile(nodes)
 g.images[0].field.b.source.flow.flowBoundary='frame'
 g.images[1].normalBoundary='frame'
 validateProgram(g)
 assertDistinctBlends(g)
 g.colorPalette=p
 g.lineage={kind:'keeper-forest',experiment:'golden',mode:align?'aligned':turn?'turn':'straight',parents,signals,seed,type,source,lobes,dist,ratio,sectors,
  material:'relief',colorDesign:p.design,forms:nodes.map(t=>t.form),
  edges:nodes.flatMap(t=>Object.entries(t.inputs).map(([k,v])=>nodes[parseInt(v)].form+'>'+k+'>'+t.form))}
 for(const id of parents)seen.add(id)
 return g
}
export function goldSet(turn,align=false){
 const seen=new Set()
 return Array.from({length:64},(_,i)=>golden(1221530000+8*i,seen,turn,align))
}
