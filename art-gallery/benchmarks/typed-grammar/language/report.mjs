import {createHash} from "node:crypto"
import fs from 'node:fs'
import assert from 'node:assert/strict'
import {specification,activeParameters} from './spec.mjs'
const read=name=>JSON.parse(fs.readFileSync('cache/'+name+'.json'))
const js=read('js'),spec=read('spec'),checks=read('checks')
assert.deepEqual(spec,JSON.parse(JSON.stringify(specification)),'Regenerate the JS fixtures after changing the specification')
assert.equal(createHash("sha256").update(fs.readFileSync("cache/request.json")).digest("hex"),fs.readFileSync("cache/request.sha256","utf8").split(" ")[0])
const cuda=fs.readFileSync('cache/cuda.jsonl','utf8').trim().split('\n').map(x=>JSON.parse(x))
assert.deepEqual(js.errors,[])
assert.deepEqual(cuda.map(x=>x.name),js.results.map(x=>x.name))
assert(cuda.every(x=>Number.isFinite(x.mae)), 'CUDA failures. Check cache/cuda.jsonl')
const results=cuda.map((x,i)=>({...x,jsRange:js.results[i].range}))
const examples=read('request').requests.filter(x=>['fbm → field','Nested shared image graph','warp chain','stage/transform/tile → color','transform/brick/scalar → field','transform/glide/scalar → field','transform/dihedral/vector → field','growth → field'].includes(x.name)).map(({name,program})=>({name,program}))
for(const [form,f] of Object.entries(spec.forms))f.active=activeParameters({form})
const report={spec,checks,results,examples,size:js.size,values:js.values,controls:js.controls}
fs.writeFileSync('../../../dist/graph-language/data.json',JSON.stringify(report))
console.log(results.length,'paired renders, max full RGB MAE',Math.max(...results.map(x=>x.mae)))
// Keep known differences visible. Any new mismatch or worse baseline fails
// the regression gate, even if the whole-suite average is very small.
const expected=new Map([
 ['transform/rotate/vector → field',[629,197,.177]],
 ['transform/dihedral/vector → field',[805,218,.162]],
 ...['transform/rotate/scalar → field','symmetry/rotate/scalar → field',
     'stage/transform/rotate → color','post/transform/rotate → art'].map(k=>[k,[44,190,.067]]),
 ...['transform/mirrorX/scalar → field','symmetry/mirrorX/scalar → field'].map(k=>[k,[1,1,.00001]])
])
for(const r of results){
 const [changed,peak,mean]=expected.get(r.name)??[0,0,0]
 assert(r.changed<=changed&&r.max<=peak&&r.mae<=mean,'Renderer regression '+r.name)
}
