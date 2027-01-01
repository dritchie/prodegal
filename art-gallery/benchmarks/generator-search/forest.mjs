// Reassemble typed expressions across the entire keeper corpus before rendering.
import fs from 'node:fs'
import {forms} from '../typed-grammar/language/spec.mjs'
import {compile} from '../typed-grammar/language/compile.mjs'
import {rng} from '../../dist/engine.js'
import {samplePalette} from '../../dist/continuous-palette.js'
import {assertDistinctBlends} from '../../dist/guided-blends.js'
const bank=JSON.parse(fs.readFileSync('../../dist/atelier/runs/references/forest.json'))
const byType={}
for(const [id,g] of bank.entries())for(const [i,n] of g.entries()){
 const f=forms[n.form]
 if(!f)continue
 for(const [port,t] of Object.entries(f.outputs)){
  const group=byType[t]??={}
  ;(group[n.form]??=[]).push([id,i,port])
 }
}
const key=k=>forms[k].op||k.split('/')[0]
export function audit(nodes){
 const used=new Set()
 for(const {form,inputs} of nodes){
  if(form!=='art'&&used.has(key(form)))throw Error('duplicate producer '+form)
  used.add(key(form))
  if(Object.values(inputs).some(x=>x.startsWith('@')))throw Error('external dependency')
 }
}
export function forest(v,plan,keySeed=v){
 const random=rng(keySeed*7919),pick=a=>a[Math.floor(random()*a.length)]
 const freq=new Map(),result=[]
 for(let slot=0;slot<64;slot++){
  const seed=18000000+keySeed*64+slot,palette=samplePalette((seed^0x53a9c271)>>>0).palette
  const current=v>=1336&&random()<.52
  const collage=!current&&v>=1334&&random()<(v>=1410?.40:v>=1401?.34:.58)
  let best,score=-Infinity,valid=0,last
  for(let attempt=0;attempt<1600&&valid<8;attempt++){
   const used=new Set(),nodes=[],parents=new Set(),edges=[]
   const budget=4+Math.floor(random()*plan.depth)
   function grow(t,ref,depth){
    if(depth>12||nodes.length>=32)throw Error('budget')
    const groups=byType[t]
    if(!ref||random()<plan.splice){
     const options=Object.keys(groups).filter(k=>!used.has(key(k))&&(depth<6||!Object.keys(forms[k].inputs).length))
     if(!options.length)throw Error('closed')
     ref=pick(groups[pick(options)])
    }
    const [id,i,out]=ref,n=bank[id][i],form=n.form
    if(form!=='art'&&used.has(key(form)))throw Error('parallel')
    used.add(key(form));parents.add(id)
    const inputs={},params={...n.params}
    if('seed' in params)params.seed=Math.floor(random()*2147483647)
    if(forms[form].kind==='material')params.colors=palette.colors
    for(const [port,link] of Object.entries(n.inputs)){
     if(link.startsWith('@'))throw Error('external')
     const [j,o]=link.split('.')
     inputs[port]=grow(forms[form].inputs[port],[id,+j,o],depth+1)
     edges.push(nodes[parseInt(inputs[port])].form+'>'+port+'>'+form)
    }
    nodes.push({form,inputs,params})
    return (nodes.length-1)+'.'+out
   }
   try{
    if(collage||current){
     // Design the spatial division independently of both painted fields.
     function emit(form,inputs,params,out='field'){
      if(used.has(key(form)))throw Error('collision')
      used.add(key(form))
      nodes.push({form,inputs,params})
      for(const [port,x] of Object.entries(inputs))edges.push(nodes[parseInt(x)].form+'>'+port+'>'+form)
      return nodes.length-1+'.'+out
     }
     const paint=(input)=>{
      const form=pick(['applyPalette','glaze','relief','iridescent'].filter(k=>!used.has(key(k))))
      const [id,i]=pick(byType.image[form])
      parents.add(id)
      const field=input??grow('scalar',null,1)
      const colors=random()<.5?palette.colors:[...palette.colors].reverse()
      return emit(form,{field},{...bank[id][i].params,colors},'color')
     }
     const source=pick(['waves','cells','fbm','shapes','shapes','gyroid','julia','ridged'])
     const [id,i]=pick(byType.scalar[source])
     parents.add(id)
     const p={...bank[id][i].params,seed:Math.floor(random()*2147483647)}
     if(source==='shapes')Object.assign(p,{shape:pick(['circle','band','spots','crescent','box','diamond','ring']),profile:'fill',x:.2+.6*random(),y:.2+.6*random(),radius:.18+random()*.35,coordinateScale:.6+random(),bandFrequency:4+random()*10})
     if(source==='cells')p.siteCount=3+Math.floor(random()*11)
     if(['fbm','ridged','waves'].includes(source))p.frequency=1+random()*3
     let mask=emit(source,{},p)
     if(current){
      // A large structure steers finer marks instead of cutting a hole in them.
      const flow=emit('curl',{field:mask},{amount:.3+random()*.7},'velocity')
      let field=grow('scalar',null,1)
      if(random()<(v>=1410?.51:.45)){
       field=emit('traceFlow',{field,flow},{seed,strokeCount:500+Math.floor(3000*random()),steps:30+Math.floor(90*random()),strokeRadius:.55+random(),strokeOpacity:.2+random()*.55,speedScale:.6+random()},pick(['coverage','value']))
      }else{
       field=emit('advect',{a:field,flow},{steps:8+Math.floor(30*random()),stepSize:.8+random()*2})
       if(random()<(v>=1410?.28:.5))field=emit('contourBands',{field},{lineFrequency:3+random()*12,lineWidth:.08+.25*random(),lineSharpness:12},'coverage')
      }
      field=emit('normalize',{a:field},{})
      emit('art',{color:paint(field)},{seed},'art')
     }else{
     if(source!=='shapes'){
      mask=emit('normalize',{a:mask},{})
      mask=emit('threshold',{a:mask},{amount:.32+random()*.36,sharpness:24+random()*60})
     }
     const foreground=paint(),background=paint()
     const color=emit('composite',{foreground,background,mask},{opacity:1,blend:'normal'},'color')
     emit('art',{color},{seed},'art')
     }
    }else grow('program',pick(byType.program.art),0)
    if(v>=1334&&nodes.some(n=>n.form==='constant'||n.form==='solidColor'))continue
    if(!nodes.some(n=>forms[n.form].kind==="material")||parents.size<2||nodes.length<3||nodes.length>32)continue
    audit(nodes)
    const g=compile(nodes)
    assertDistinctBlends(g)
    valid++
    const features=[...used,...edges]
    const diversity=features.reduce((s,k)=>s+1/Math.sqrt(1+(freq.get(k)||0)),0)/features.length
    const value=plan.rarity*diversity+random()*.16-Math.abs(nodes.length-budget)*.024
    if(value>score){
     score=value
     g.colorPalette=palette
     g.lineage={kind:'keeper-forest',collage,current,parents:[...parents],forms:nodes.map(n=>n.form),edges,seed}
     best={g,features}
    }
   }catch(e){last=e}
  }
  if(!best)throw last??Error('no legal expression')
  for(const k of best.features)freq.set(k,(freq.get(k)||0)+1)
  result.push(best.g)
 }
 return result
}
