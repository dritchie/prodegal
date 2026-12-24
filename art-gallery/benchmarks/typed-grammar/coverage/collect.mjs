import fs from 'node:fs'
import assert from 'node:assert/strict'
import {catalog,newRecord,addedNode} from '../../../dist/graph-editor/catalog.js'
import {inspectorControls,mappingControls,mappingDisabled,warpControls} from '../../../dist/graph-editor/inspector-controls.js'
import {parameterSchema} from '../../../dist/graph-editor/parameter-schema.js'
import {ACTIVE_HYBRID_METHODS,HYBRID_METHOD_LABELS} from '../../../dist/hybrid-methods.js'
import {WARP_TYPES} from '../../../dist/coordinate-warps.js'
import {encodePrograms} from '../../../dist/program-format.js'
import {validateProgram} from '../../../dist/hybrid-genome.js'
import {renderPixels} from '../../../dist/engine.js'
import {codec} from '../compact/codec.mjs'
import {quantCodec} from '../quant/quantized.mjs'
import {tokenizer} from '../tokens/tokenizer.mjs'
import {draw,exhausted} from '../grammar.mjs'
const read=p=>JSON.parse(fs.readFileSync(p))
const schema=read('coverage/cache/data/tokens-v1/schema.json'),vocab=read('../../dist/graph-tokens/vocab.json'),tok=tokenizer(vocab),compact=codec(schema),quant=quantCodec(schema,read('coverage/cache/data/tokens-v1/rules.json'))
function controls(n,p){
 const list={}
 for(const [key,value] of Object.entries(p)){
  const e=parameterSchema(n,{edit:{key,value,path:[key]}})
  if(e)list[key]=e.options?.filter(o=>!o.disabled).map(o=>o.value)??(e.type==='number'?[String(e.min),String(e.max)]:e.type)
 }
 return list
}
const editor=catalog.map(({op,kind,inputs,optional,outputs})=>{
 const n=addedNode(newRecord(op,1,{}))
 return {op,kind,inputs,optional,outputs,controls:controls(n,inspectorControls(n))}
})
const maps={}
for(const mode of ['mirrorX','mirrorY','mirrorXY','rotate','dihedral','tile','brick','glide','kelvin','mobius','logPolar','wallpaper','hyperbolic','joukowski']){
 const params=mappingControls({mode,variation:'alternate'}),n={op:'transform',params,edit:{kind:'mapping'}}
 maps[mode]=controls(n,Object.fromEntries(Object.entries(params).filter(([k])=>!mappingDisabled(n,k))))
}
const warps=Object.fromEntries(WARP_TYPES.map(type=>[type,Object.keys(warpControls({type}))]))
const tests=[],probes=[]
function test(label,g,render=true){
 let stage='engine',code,ids
 try{
  if(render){validateProgram(g);assert.equal(renderPixels(g,48).length,48*48*4)}
  stage='serialization'
  const encoded=encodePrograms(g)
  if(render){
   const pixels=renderPixels(g,384),rgb=Array.from({length:32},(_,y)=>Array.from({length:32},(_,x)=>Array.from(pixels.slice((y*384+x)*48,(y*384+x)*48+3))))
   tests.push({label,graph:encoded,rgb})
  }
  stage='compact';code=compact.encode(encoded)
  stage='quantizer';const q=quant.encode(code)
  stage='tokens';ids=tok.encode(q.code)
  assert.equal(tok.decode(ids),q.code)
  stage='replay';const back=quant.decode(q)
  if(render){validateProgram(back);assert.equal(renderPixels(back,48).length,48*48*4)}
  probes.push({label,stage:'encoded',ids:Array.from(ids)})
 }catch(e){probes.push({label,stage,reason:e.message.slice(0,110)})}
}
const basic={version:2,fieldFormat:'literal-v1',seed:2,layers:[{treatment:'applyPalette',field:{op:'constant',value:.2},palette:1,light:.2,frequency:.3,opacity:1,blend:'normal'}],effects:[],pipeline:[]}
test('Ordinary palette index',basic)
for(const [label,f] of Object.entries({
 'Explicit neutral and color stops':g=>g.layers[0].colors=['#000000','#777777','#ff0011','#00aa11','#ffffff'],
 'Negative constant':g=>g.layers[0].field.value=-.5,
 'Constant above one':g=>g.layers[0].field.value=1.2,
 'Reordered constant keys':g=>g.layers[0].field={value:.2,op:'constant'},
 'Five layers':g=>g.layers=Array.from({length:5},()=>structuredClone(g.layers[0])),
 'RGB solid root':g=>{delete g.layers;g.image={op:'solidColor',color:[.1,.2,.4]}},
 'Explicit nested composite':g=>{delete g.layers;const solid={op:'solidColor',color:[.1,.2,.4]};g.image={op:'composite',foreground:solid,background:{op:'composite',foreground:solid,background:solid}}},
 'Explicit grain seed':g=>g.pipeline=[{op:'grain',amount:.3,seed:22}],
 'Twelve octaves':g=>g.layers[0].field={op:'fbm',seed:42,frequency:4,basis:'value',octaves:12,lacunarity:2,persistence:.5},
 'Four octaves':g=>g.layers[0].field={op:'fbm',seed:42,frequency:4,basis:'value',octaves:4,lacunarity:2,persistence:.5},
 'Nested composite with scalar solids':g=>{delete g.layers;const a={op:'constant',value:.2};g.image={op:'composite',foreground:a,background:{op:'composite',foreground:a,background:a}}},
 'Hybrid-free root with named pigment':g=>{delete g.layers;g.image={op:'pigment',palette:1,field:{op:'constant',value:.2}}},
 'Tiled scalar':g=>g.layers[0].field={op:'symmetry',a:g.layers[0].field,amount:.5,symmetry:{mode:'tile',count:3,rows:3}},
 'Three repeated layers':g=>g.layers=Array.from({length:3},()=>structuredClone(g.layers[0])),
})){const g=structuredClone(basic);f(g);test(label,g)}
for(let i=1;i<=300;i++)test('review',read('../../dist/type-only/'+i+'.json'),false)
for(let i=1;i<=1000;i++){try{test('random',draw(i+500000000),false)}catch(e){if(e!==exhausted)throw e}}
console.log(probes.slice(0,11).map(({label,stage,reason})=>[label,stage,reason]))
fs.writeFileSync('coverage/cache/editor.json',JSON.stringify({editor,maps,warps,active:ACTIVE_HYBRID_METHODS,legacy:Object.keys(HYBRID_METHOD_LABELS).filter(k=>!ACTIVE_HYBRID_METHODS.includes(k)),probes}))

fs.writeFileSync('coverage/cache/request.json',JSON.stringify({tests,examples:probes.filter(x=>x.ids).map(({ids},index)=>({ids,temp:1,index}))}))
