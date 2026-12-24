import {forms,activeParameters,specification} from './spec.mjs'
import {node} from './codec.mjs'
import {accepts} from '../../../dist/graph-editor/field-types.js'
import {priorsFor,hybridPriors,nodePriors} from '../../../dist/node-sampling.js'
import {rng} from '../../../dist/genetics.js'
import {samplePalette} from '../../../dist/color-harmony.js'
import {paletteFromLatents} from '../../../dist/continuous-palette.js'

// Intervals for controls without a discovery prior. These never change legality.
export const extra={gpuResolution:[192,384],samplesPerPixel:[6,18],burnIn:[25,75],
 isoLevel:[.3,.7],inputMin:[0,.25],inputMax:[.75,1],sectors:[3,12],contrast:[.6,1.4],
 paletteOffset:[1,7],frequency:[1.5,6],angle:[-Math.PI,Math.PI],phase:[0,2*Math.PI],
 amount:[0,1],detail:[0,1],opacity:[0,1],alpha:[0,1],feedRate:[0,.1],killRate:[0,.1],
 variant:[0,3],strength:[0,1],x:[.2,.8],y:[.2,.8],radius:[.15,.4],softness:[.025,.16]}
export function numeric(r,d,prior,prob){
 const {min,max,integer}=d
 const a=Math.max(min,prior.min), b=Math.min(max,prior.max)
 if(!(a<=b))throw Error('Incompatible prior '+JSON.stringify(prior))
 const log=prior.log&&a>0&&!integer
 const f=log?Math.log:x=>x, inv=log?Math.exp:x=>x
 const A=f(a),B=f(b),eligible=min<a||max>b
 const tail=eligible&&r()<prob
 if(!tail)return {v:integer?a+Math.floor(r()*(b-a+1)):inv(A+r()*(B-A)),eligible,tail}
 const upper=min===a||(b<max&&r()<.5)
 const limit=upper?max:min,edge=upper?b:a,sign=upper?1:-1
 const span=Math.abs(f(Math.max(log?Number.MIN_VALUE:-Infinity,limit))-f(edge))
 const scale=Math.max(integer?1:1e-6,(B-A)/4)
 const dist=-scale*Math.log1p(-r()*(-Math.expm1(-span/scale)))
 return {v:integer?edge+sign*(1+Math.floor(dist)):inv(f(edge)+sign*dist),eligible,tail}
}
const menu={}
for(const t of ['vector','scalar','unit','image','program']){
 const families=new Map()
 for(const [k,f] of Object.entries(forms)){
  const keys=Object.keys(f.outputs).filter(o=>t==='unit'?o==='coverage'||['normalize','threshold','cells','fbm','waves','gyroid','reaction','growth','branches','fracture','flame','tiles','deposition','physarum','julia','ridged','gabor'].includes(k):f.outputs[o]===t)
  if(!keys.length)continue
  const family=['stage','postProgram'].includes(f.kind)?'stage/'+f.op:f.op??(f.method?'hybrid':k)
  if(!families.has(family))families.set(family,[])
  families.get(family).push({k,keys})
 }
 menu[t]=families
}
const order={shape:1,profile:2,stack:1,variation:1,octaves:1,retainHistory:1,specular:1,transforms:3,frequency:4}
const keys=Object.fromEntries(Object.entries(forms).map(([k,f])=>[k,Object.keys(f.params).sort((a,b)=>(order[a]??5)-(order[b]??5))]))
export function draw(seed,target=null){
 const r=rng(seed),pick=a=>a[Math.floor(r()*a.length)],nodes=[],pool=[],stats={sources:[],eligible:0,tails:0,tailCounts:{}}
 const rate=pick([0,0,0,0,0,.05,.05,.05,.05,.2]),shared=r()<.7
 Object.assign(stats,{rate,shared})
 let common
 function ramp(){
  if(shared&&common)return common
  const z=r(),source=z<.7?'continuous':z<.9?'authored':'free'
  stats.sources.push(source)
  return common=source==='continuous'?paletteFromLatents(Array.from({length:12},r)).colors:source==='authored'?samplePalette(r).colors:
   Array.from({length:5},()=>{const x=r(),v=x<.05?0:x<.10?0xffffff:x<.2?Math.floor(256*r())*65793:Math.floor(16777216*r());return '#'+v.toString(16).padStart(6,'0')})
 }
 function paramsFor(form,inputs){
  const f=forms[form],p={},rec={form,params:p,inputs}
  if(f.kind==='material')p.colors=ramp()
  for(const key of keys[form]){
   if(key==='palette'||key==='compose'||key==='colors'||!activeParameters(rec).includes(key))continue
   const d=f.params[key]
   if(key==='seed'){p.seed=Math.floor(r()*2147483648);continue}
   if(d.type==='enum'){
    let vs=d.values
    if(key==='profile')vs=vs.filter(v=>['band','spots'].includes(p.shape)?v==='soft':p.shape==='circle'||v!=='soft')
    p[key]=pick(vs);continue
   }
   if(d.type==='vector'){p[key]=Array.from({length:d.size},()=>key==='color'?r():(r()-.5)*.02);continue}
   if(d.type==='list'){
    if(r()<.5)p[key]=Array.from({length:3+Math.floor(4*r())},()=>({x:r()-.5,y:r()-.5,scale:.25+.45*r(),angle:r()*Math.PI*2,variation:Math.floor(4*r())}))
    continue
   }
   const [m,k]=key.split('.')
   const base=k?hybridPriors[m]?.[k]:priorsFor({...f.defaults,...p,op:f.op??form,type:f.warp,mode:f.mode,...p.profile==='bands'?{frequency:1}:{}})[key]
   let prior=base??nodePriors[form]?.[key]
   if(base?.values)prior={min:Math.min(...base.values),max:Math.max(...base.values)}
   if(!prior){
    if(!extra[key])throw Error('missing prior '+form+'.'+key)
    const [min,max]=extra[key];prior={min,max}
   }
   const bounds=form==='branches'&&['startX','startY'].includes(key)?{...d,min:0,max:1}:d
   const periodic=['angle','phase','orientation','light','direction','variant'].includes(key)
   const x=numeric(r,bounds,periodic?{...prior,min:Math.max(prior.min,d.min),max:Math.min(prior.max,d.max)}:prior,periodic?0:rate)
   p[key]=x.v
   if(!periodic&&x.eligible){
    stats.eligible++;stats.tails+=+x.tail
    stats.tailCounts[key]=(stats.tailCounts[key]??0)+ +x.tail
   }
  }
  if(f.mode&&p.variation==='alternate')p.colors=ramp()
  if(f.warp){
   const prior=nodes[parseInt(inputs.a??inputs.base)]
   if(forms[prior?.form]?.warp&&prior.params.boundary===p.boundary&&r()<.5)p.compose=true
  }
  for(const [lo,hi] of [['initialPoints','maxCurvePoints'],['minDeposition','maxDeposition'],['startMinX','startMaxX'],['startMinY','startMaxY'],['initialAngleMin','initialAngleMax'],['branchAngleMin','branchAngleMax']])
   if(p[lo]>p[hi])throw Error('dependent bounds '+lo)
  return p
 }
 let budget=96
 function make(t,d,forced){
  const families=menu[t]
  const feasible=({k})=>Object.entries(forms[k].inputs).every(([port,type])=>forms[k].optional.includes(port)||d>(type==='program'?1:0))
  const choices=[...families.keys()].filter(op=>families.get(op).some(feasible))
  if(t==='program'&&!forced){
   choices.splice(choices.indexOf('art'),1)
   for(const [family,variants] of menu.image)if(!family.startsWith('stage/')&&variants.some(({k})=>Object.keys(forms[k].inputs).every(p=>forms[k].optional.includes(p)||d>=2)))choices.push(family)
  }
  const refs=pool.filter(o=>o.depth<=d&&accepts(o.type,t))
  if(!forced&&refs.length&&r()<refs.length/(refs.length+choices.length))return pick(refs)
  if(--budget<0)throw Error('budget')
  const choice=forced?null:pick(choices)
  if(choice&&!families.has(choice))return wrap(make('image',d-1,pick(menu.image.get(choice))))
  const {k,keys:outputs}=forced??pick(families.get(choice).filter(feasible))
  const f=forms[k],inputs={}
  let depth=0
  for(const [port,type] of Object.entries(f.inputs)){
   if(f.optional.includes(port)&&(d<=0||r()<.5))continue
   const parent=specification.constraints.binding[f.kind]
   if(parent&&type==='scalar'&&r()<.1){inputs[port]='@'+pick(parent)+'.'+pick(specification.channels);continue}
   const src=make(type,d-1)
   inputs[port]=src.ref;depth=Math.max(depth,src.depth+1)
  }
  const params=paramsFor(k,inputs)
  const next=node(k,params,inputs,nodes),id=nodes.push(next)-1
  const added=Object.entries(next.fields).map(([key,type])=>({key,type,depth,ref:id+'.'+key}))
  pool.push(...added)
  return pick(added.filter(x=>outputs.includes(x.key)))
 }
 // A program can start with a stage, hybrid or any direct image constructor.
 // Avoid extra weight for stage aliases at both program and image level.
 function wrap(x){
  if(--budget<0)throw Error('budget')
  const next=node('art',{seed:Math.floor(r()*2147483648)},{color:x.ref},nodes)
  const result={ref:nodes.length+'.art',type:next.fields.art,depth:x.depth+1}
  nodes.push(next);pool.push(result)
  return result
 }
 if(target){
  const f=forms[target],out=pick(Object.keys(f.outputs)),t=f.outputs[out]
  let x=make(t,8-({program:0,image:1,scalar:2,vector:3}[t]),{k:target,keys:[out]})
  function append(form,inputs){
   const next=node(form,paramsFor(form,inputs),inputs,nodes)
   return {ref:(nodes.push(next)-1)+'.'+Object.keys(next.fields)[0]}
  }
  if(t==='vector')x=append('advect',{flow:x.ref,a:make('scalar',4).ref})
  if(['scalar','vector'].includes(t))x=append('applyPalette',{field:x.ref})
  if(t!=='program')wrap(x)
 }else make('program',8)
 if(nodes.length>96)throw Error('budget')
 return {graph:nodes.map(({fields,...n})=>n),stats}
}
