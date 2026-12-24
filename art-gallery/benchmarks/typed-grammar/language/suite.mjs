import {sample} from './sample.mjs'
import assert from 'node:assert/strict'
import {deflateSync} from 'node:zlib'
import fs from 'node:fs'
import {forms,specification} from './spec.mjs'
import {catalog} from '../../../dist/graph-editor/catalog.js'
import {encode,decode} from './codec.mjs'
import {compile} from './compile.mjs'
import {renderPixels} from '../../../dist/engine.js'
import {renderHybrid} from '../../../dist/hybrid-renderer.js'
import {samplePalette} from '../../../dist/color-harmony.js'
import {rng} from '../../../dist/genetics.js'
const size=192,results=[],requests=[],errors=[]
const n=(form,inputs={},params={})=>({form,inputs,params})
const colors=['#000000','#808080','#ff0011','#00aa11','#ffffff']
function fixture(form,params={},output=Object.keys(forms[form].outputs)[0],subset=255){
 const f=forms[form],graph=[],refs={}
 function put(node,port){return (graph.push(node)-1)+'.'+port}
 function source(t){
  if(refs[t])return refs[t]
  switch(t){
  case 'scalar':case 'unit':return refs[t]=put(n('fbm'),'field')
  case 'vector':return refs[t]=put(n('gradient',{field:source('scalar')}),'velocity')
  case 'image':return refs[t]=put(n('applyPalette',{field:source('scalar')},{colors}),'color')
  case 'program':return refs[t]=put(n('art',{color:source('image')}),'art')
  }
  throw Error(t)
 }
 const inputs={}
 for(const [port,type] of Object.entries(f.inputs)){
  const i=f.optional.indexOf(port)
  if(i<0||subset&(1<<i))inputs[port]=source(type)
 }
 let r=put(n(form,inputs,params),output),type=f.outputs[output]
 if(type==='vector'){r=put(n('advect',{a:source('scalar'),flow:r}),'field');type='scalar'}
 if(type==='scalar'){r=put(n('applyPalette',{field:r},{colors}),'color');type='image'}
 if(type==='image')put(n('art',{color:r}),'art')
 return graph
}
function round(g){
 const t=encode(g),d=decode(t)
 assert.deepEqual(d,g)
 assert.deepEqual(encode(d),t)
 return d
}
function test(name,g){
 try{
  const program=compile(round(g))
  const p=program.version===3?renderHybrid(program,size):renderPixels(program,size)
  assert.equal(p.length,size*size*4)
  const bytes=Buffer.from(p).filter((_,i)=>i%4!==3)
  const rgb=deflateSync(bytes).toString('base64')
  results.push({name,range:bytes.reduce((a,v)=>Math.max(a,v),0)-bytes.reduce((a,v)=>Math.min(a,v),255)})
  requests.push({name,program,rgb})
 }catch(e){errors.push([name,e.message]);console.error(name,e.stack.split('\n').slice(0,3).join(' '))}
}
for(const {op} of catalog)assert.ok(Object.values(forms).some(f=>f.op===op),op)
let controls=0,values=0
for(const [key,f] of Object.entries(forms)){
 for(const output of Object.keys(f.outputs))test(key+' → '+output,fixture(key,{},output))
 for(let i=0;i<(1<<f.optional.length)-1;i++)test(key+' sockets '+i,fixture(key,{},undefined,i))
 for(const [k,d] of Object.entries(f.params)){
  controls++
  const cases=d.type==='list'?[[{angle:1,scale:.3,x:.1,y:-.4,variation:0}]]:d.values??(d.type==='colors'?[colors]:d.type==='vector'?[Array(d.size).fill(-.5)]:[d.min,d.max])
  for(const value of cases){
   try{round(fixture(key,{[k]:value}));values++}catch(e){throw Error(key+' '+k+' '+value+' '+e.stack)}
  }
 }
}
for(const [key,params] of [
 ['constant',{value:-.5}],['constant',{value:1.2}],['fbm',{octaves:12}],['growth',{iterations:5,initialPoints:8}],
 ['stage/grain',{seed:314159}],['transform/hyperbolic/scalar',{cx:.23,cy:-.1,p:5,q:6,zoom:1.45}],
 ['transform/joukowski/scalar',{direction:'inverse'}],['stage/transform/brick',{variation:'alternate',colors}],
 ['hybrid/shade',{stack:['relief','multiscale'],guideChannel:'edge'}],
 ['applyPalette',{colors}],['applyPalette',{colors:samplePalette(rng(323)).colors}],
 ['linearRemap',{inputMin:-1,inputMax:2,outputMin:-.2,outputMax:1.5}]
])test(key+' '+JSON.stringify(params),fixture(key,params))
for(const channel of specification.channels)test('read '+channel,fixture('artworkChannel',{channel}))
for(const blend of forms.composite.params.blend.values)test('blend '+blend,fixture('composite',{blend,opacity:.65}))
for(const value of [0,1,.2,.5,-.4,1.2])test('constant '+value,fixture('constant',{value}))
test('explicit flame',fixture('flame',{transforms:[{angle:.2,scale:.35,x:.2,y:0,variation:0},{angle:1.5,scale:.6,x:-.3,y:.2,variation:1}]}))
test('warp chain',[n('fbm'),n('deform/bend',{a:'0.field'}),n('deform/twist',{a:'1.field'},{compose:true}),n('applyPalette',{field:'2.field'},{colors}),n('art',{color:'3.color'})])
test('hybrid with post and bound mask',[n('fbm'),n('applyPalette',{field:'0.field'},{colors}),n('art',{color:'1.color'}),n('solidColor',{},{color:[1,0,0]}),n('art',{color:'3.color'}),n('hybrid/relief',{a:'2.art',b:'4.art',mask:'@a.edge'}),n('post/bloom',{base:'5.art',mask:'@self.height'})])
for(let i=1;i<=16;i++)test('sample '+i,sample(i,3))
test('circle bands',fixture('shapes',{frequency:5,profile:'bands',shape:'circle'}))
test('soft spots',fixture('shapes',{profile:'soft',shape:'spots'}))
test('soft band',fixture('shapes',{profile:'soft',shape:'band'}))
// Read a bare image binding before any simulation has supplied a bundle.
for(const channel of ['speed','vorticity','orientation','chemA','chemB']){
 const base=[n('waves'),n('applyPalette',{field:'0.field'},{colors})]
 const field='@self.'+channel
 test('image self '+channel,[...base,n('stage/glaze',{base:'1.color',field}),n('art',{color:'2.color'})])
 test('program self '+channel,[...base,n('art',{color:'1.color'}),n('post/glaze',{base:'2.art',field})])
}
const nested=[n('solidColor',{},{color:[1,.5,0]}),n('fbm'),n('applyPalette',{field:'1.field'},{colors}),
 n('composite',{foreground:'0.color',background:'2.color',mask:'1.field'}),
 n('composite',{foreground:'3.color',background:'0.color',mask:'1.field'},{blend:'screen',opacity:.7}),
 n('art',{color:'4.color'})]
test('Nested shared image graph',nested)
assert.equal(compile(nested).images.length,4)
for(const bad of [
 [n('fbm',{}, {octaves:13})],[n('fbm',{},{unknown:3})],[n('constant',{},{value:NaN})],
 [n('solidColor'),n('invert',{a:'0.color'})],[n('fluid'),n('normalize',{a:'0.velocity'})],
 [n('fbm'),n('advect',{flow:'0.field',a:'0.field'})],[n('constant',{},{value:-1}),n('applyPalette',{field:'0.field',alpha:'0.field'})],
 [n('invert',{a:'0.field'})],[n('applyPalette',{field:'1.field'}),n('fbm')]
])assert.throws(()=>encode([...bad,n('solidColor'),n('art',{color:bad.length+'.color'})]))
assert.throws(()=>decode(encode(nested).slice(0,-1)))
assert.throws(()=>decode([...encode(nested),'end']))
const summary={size,controls,values,results,errors}
fs.mkdirSync('cache',{recursive:true})
fs.writeFileSync('cache/request.json',JSON.stringify({size,requests}))
fs.writeFileSync('cache/js.json',JSON.stringify(summary))
fs.writeFileSync('cache/spec.json',JSON.stringify(specification,null,2))
console.log({forms:Object.keys(forms).length,controls,values,passed:results.length,errors:errors.length})
if(errors.length)process.exitCode=1
