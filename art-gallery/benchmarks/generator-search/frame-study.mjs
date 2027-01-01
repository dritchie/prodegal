// A renderer comparison. Only opt in visible lighting nodes, never nested inputs.
import fs from 'node:fs'
import assert from 'node:assert/strict'
import {renderPixels} from '../../dist/engine.js'
import {png} from '../guided-review/png.mjs'
import {assertDistinctBlends} from '../../dist/guided-blends.js'
import {audit} from './forest.mjs'
const root='../../dist/atelier/runs/'
const draw=i=>String(i).padStart(2,'0')
const cases=[]
const read=path=>JSON.parse(fs.readFileSync(root+path+'.json'))
for(const kind of ['facetPlain','facetBody','facetLight','contextBroad']){
 const matches=[]
 for(let i=0;i<64;i++){
  const id=kind+'/'+draw(i),layer=read(id).images[0]
  if(['relief','iridescent'].includes(layer.treatment)||layer.pipeline?.[0]?.op==='relief')matches.push(id)
 }
 // Systematic samples plus previously reported failures.
 const selected=new Set(({facetLight:[18,44],contextBroad:[49,51]})[kind]?.map(i=>kind+'/'+draw(i)))
 assert([...selected].every(x=>matches.includes(x)))
 for(let i=0;i<16&&selected.size<16;i++)selected.add(matches[Math.floor((i+.5)*matches.length/16)])
 assert.equal(selected.size,16)
 cases.push(...selected)
}
const render=g=>renderPixels(g,900,undefined,null,{nativeResolution:true})
for(let i=Number(process.argv[2]);i<cases.length;i+=3){
 if(fs.existsSync(root+'STOP'))process.exit(2)
 const name=root+'frame/'+draw(i),source=cases[i]
 if(fs.existsSync(name+'.png'))continue
 const g=read(source)
 const original=render(g)
 assert(png(900,900,original).equals(fs.readFileSync(root+source+'.png')),source+' replay mismatch')
 const paint=g.images[0]
 const lit=paint.pipeline?.[0]?.op==='relief'?paint.pipeline[0]:paint
 lit.normalBoundary='frame'
 assertDistinctBlends(g)
 audit(g.lineage.forms.map(form=>({form,inputs:{}})))
 g.lineage.frameSource=source
 const corrected=render(g)
 let changed=0
 for(let k=0;k<corrected.length;k++)if(corrected[k]!==original[k]){
  const pixel=k>>2,x=pixel%900,y=Math.floor(pixel/900)
  if(x>=5&&x<895&&y>=5&&y<895)throw Error('Unexpected change in interior '+source)
  changed++
 }
 console.log(i,source,changed)
 fs.writeFileSync(name+'.json',JSON.stringify(g))
 fs.writeFileSync(name+'.tmp',png(900,900,corrected))
 fs.renameSync(name+'.tmp',name+'.png')
}
