import assert from 'node:assert/strict'
import fs from 'node:fs'
import {forms,specification} from './spec.mjs'
import {options,encode,decode} from './codec.mjs'
import {compile} from './compile.mjs'
import {catalog,addedNode,newRecord} from '../../../dist/graph-editor/catalog.js'
import {paletteFromLatents} from '../../../dist/continuous-palette.js'
import {samplePalette} from '../../../dist/color-harmony.js'
import {rng,SOURCES,OPERATORS,EFFECTS} from '../../../dist/genetics.js'
import {renderPixels} from '../../../dist/engine.js'
import {WARP_TYPES} from '../../../dist/coordinate-warps.js'
import {SPATIAL_TRANSFORMS} from '../../../dist/spatial-transforms.js'
const n=(form,inputs={},params={})=>({form,inputs,params})
const finish=(g,port)=>[...g,n('applyPalette',{field:port}),n('art',{color:g.length+'.color'})]
for(const {op,inputs,outputs,optional} of catalog){
 const node=addedNode(newRecord(op,1,{}))
 const f=forms[op]??forms['stage/'+op]??forms[op+'/mirrorX/scalar']??forms['deform/twist']
 assert(f,op)
 for(const k of inputs){
  const key=k==='input.color'?'base':k
  assert.equal(f.inputs[key],node.types[k]==='color'?'image':node.types[k],op+'.'+key)
  if(optional.includes(k))assert(f.optional.includes(k))
 }
 for(const k of outputs)assert(k in f.outputs||k==='luminance'&&forms.artworkChannel.params.channel.values.includes(k))
}
for(const op of [...SOURCES,...OPERATORS,...EFFECTS])assert(op==='patternChannel'||Object.values(forms).some(f=>f.op===op),op)
for(const mode of SPATIAL_TRANSFORMS)assert(specification.modes.includes(mode))
for(const type of WARP_TYPES)assert(forms['deform/'+type]&&forms['stage/deform/'+type])
// Probe the same reference-domain builder the streaming decoder calls.
// Use nominal types here and test range refinements on real graphs below.
const producers=Object.values(forms).map(f=>({fields:Object.fromEntries(Object.entries(f.outputs).map(([k,kind])=>[k,{kind}]))}))
let legal=0,excluded=0
for(const f of Object.values(forms))for(const t of Object.values(f.inputs)){
 const set=new Set(options(producers,t))
 producers.forEach(({fields},i)=>{
  for(const [key,d] of Object.entries(fields)){
   const valid=d.kind===t
   assert.equal(set.has(i+'.'+key),valid)
   if(valid)legal++;else excluded++
  }
 })
}
const alpha=value=>[n('constant',{},{value}),n('applyPalette',{field:'0.field',alpha:'0.field'}),n('art',{color:'1.color'})]
for(const v of [0,.2,1])compile(alpha(v))
for(const v of [-1,2])assert.throws(()=>encode(alpha(v)))
const far=[n('waves'),...Array.from({length:514},()=>n('constant')),n('add',{a:'0.field',b:'0.field'})]
compile(finish(far,'515.field'))
const noise=octaves=>finish([n('fbm',{},{octaves})],'0.field')
assert.equal(compile(noise(12)).images[0].field.octaves,12)
assert.notDeepEqual(renderPixels(compile(noise(1)),96),renderPixels(compile(noise(12)),96))
const paint=colors=>[n('waves'),n('applyPalette',{field:'0.field'},{colors}),n('art',{color:'1.color'})]
const r=rng(1)
for(let i=0;i<100;i++){
 const a=samplePalette(r).colors,b=paletteFromLatents(Array.from({length:12},r)).colors
 for(const colors of [a,b]){
  const graph=paint(colors)
  assert.deepEqual(decode(encode(graph)),graph)
  assert.deepEqual(compile(graph).images[0].colors,colors)
 }
}
const gray=['#000000','#444444','#888888','#cccccc','#ffffff']
const p=renderPixels(compile(paint(gray)),96)
assert(p.every((v,i)=>i%4!==0||v===p[i+1]&&v===p[i+2]))
for(let i=0;i<5;i++){
 const colors=gray.slice()
 colors[i]='#aa0088'
 assert.notDeepEqual(renderPixels(compile(paint(colors)),96),p)
}
assert.throws(()=>encode(paint(gray.slice(1))))
assert.throws(()=>compile(finish([n('shapes',{},{shape:'star',profile:'soft'})],'0.field')))
assert.throws(()=>compile(finish([n('growth',{},{initialPoints:420,maxCurvePoints:4})],'0.field')))
assert.throws(()=>compile(finish([n('fbm'),n('deform/twist',{a:'0.field'},{compose:true})],'1.field')))
const stats={legal,excluded,editor:catalog.length,palettes:200}
console.log(stats)
fs.mkdirSync('cache',{recursive:true})
fs.writeFileSync('cache/checks.json',JSON.stringify(stats))
const {activeParameters}=await import('./spec.mjs')
assert(!activeParameters(n('fbm',{},{octaves:1})).includes('persistence'))
assert(activeParameters(n('fbm',{},{octaves:12})).includes('persistence'))
assert(!activeParameters(n('reaction',{seedField:'0.field'})).includes('spotCount'))
assert(activeParameters(n('reaction',{feedField:'0.field'})).includes('feedInfluence'))
assert(!activeParameters(n('applyPalette',{},{colors:gray})).includes('palette'))
assert(activeParameters(n('transform/joukowski/scalar')).includes('direction'))
assert(!activeParameters(n('deform/bend')).includes('phase'))
