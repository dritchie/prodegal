import assert from 'node:assert/strict'
import {compile} from './compile.mjs'
import {restoreImageForks,prepareImages} from '../../../dist/image-graph.js'
import {renderPixels} from '../../../dist/engine.js'
import {buildGraph} from '../../../dist/graph-editor/graph.js'
import {wire} from '../../../dist/graph-editor/wiring.js'

const n=(form,inputs={},params={})=>({form,inputs,params})
const colors=['#000000','#808080','#ff0011','#00aa11','#ffffff']
const program=compile([
 n('waves'),n('relief',{field:'0.field'},{colors}),
 n('stage/chromaticDispersion',{base:'1.color'}),
 n('stage/grain',{base:'2.color'},{seed:123}),
 n('stage/relief',{base:'2.color'}),
 n('composite',{foreground:'3.color',background:'4.color'},{blend:'softlight',opacity:.5}),
 n('art',{color:'5.color'})
])
const g=JSON.parse(JSON.stringify(program))
const [base,a,b,mix]=g.images
assert.deepEqual(g.images.map(x=>x.kind),['paint','stage','stage','composite'])
assert.equal(a.input,0)
assert.equal(b.input,0)
const expand=x=>({...base,pipeline:[...base.pipeline,...x.pipeline]})
const old={...g,images:[expand(a),expand(b),{...mix,background:0,foreground:1}]}
const restored=restoreImageForks(old)
assert.deepEqual(restored,g)
assert.deepEqual(renderPixels(g,192),renderPixels(old,192))
const model=wire(buildGraph(restored),[])
assert.equal(model.nodes.filter(n=>n.op==='chromaticDispersion').length,1)
assert.equal(model.nodes.filter(n=>n.op==='relief').length,2)
assert.ok(!model.nodes.some(n=>n.issue))
assert.throws(()=>prepareImages({...g,images:[{...a,input:0}]}),/invalid stage input/)
