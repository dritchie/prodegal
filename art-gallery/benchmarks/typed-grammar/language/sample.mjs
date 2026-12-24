// A small stress sampler. Its choices and recursion fuel never affect legality.
import {forms} from './spec.mjs'
import {rng} from '../../../dist/genetics.js'
import {samplePalette} from '../../../dist/color-harmony.js'
import {paletteFromLatents} from '../../../dist/continuous-palette.js'

export function sample(seed,depth=4){
 const random=rng(seed),pick=xs=>xs[Math.floor(random()*xs.length)],nodes=[],outputs=[]
 function make(type,d){
  const earlier=outputs.filter(x=>x.type===type)
  if(earlier.length&&random()<.15)return pick(earlier).ref
  // Use a known bounded producer for alpha. Decoder range inference is broader.
  const choices=Object.entries(forms).filter(([k,f])=>{
   if(type==='unit')return k==='fbm'
   if(!Object.values(f.outputs).includes(type))return false
   if(d>0)return true
   if(type==='program')return k==='art'
   if(type==='vector')return k==='gradient'
   return !Object.keys(f.inputs).length
  })
  const [form,f]=pick(choices),inputs={},params={}
  for(const [key,t] of Object.entries(f.inputs)){
   if(f.optional.includes(key)&&(d<=0||random()<.5))continue
   inputs[key]=make(t,d-1)
  }
  if(f.params.seed)params.seed=Math.floor(random()*2147483648)
  if(f.kind==='material')params.colors=random()<.5?samplePalette(random).colors:paletteFromLatents(Array.from({length:12},random)).colors
  if(form==='solidColor')params.color=Array.from({length:3},random)
  if(form==='constant')params.value=3*random()-1
  if(f.params.blend)params.blend=pick(f.params.blend.values)
  if(f.params.octaves)params.octaves=1+Math.floor(random()*12)
  const i=nodes.push({form,inputs,params})-1
  const added=Object.entries(f.outputs).map(([k,t])=>({type:t,ref:i+'.'+k}))
  outputs.push(...added)
  return pick(added.filter(o=>o.type===(type==='unit'?'scalar':type))).ref
 }
 make('program',depth)
 return nodes
}
